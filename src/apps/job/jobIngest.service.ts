import JobModel from "../../models/job.model.js";
import { ensureSovereignBotUser } from "../../utils/ensureSystemBot.js";
import { JOB_STATUS_ENUM, JOB_TYPE_ENUM, WORK_PLACE_ENUM } from "../../utils/enums.utils.js";

type ExternalJobRecord = {
    externalSource: "usajobs" | "serpapi";
    externalId: string;
    externalApplyUrl?: string;
    jobTitle: string;
    companyName: string;
    jobDescription: string;
    jobLocation?: string;
    city?: string;
    state?: string;
    country?: string;
    jobType?: string;
    workPlaceType?: string;
    jobSalaryFrom?: number;
    jobSalaryTo?: number;
};

const normalizeJobType = (raw?: string): string => {
    const value = (raw || "").toLowerCase();
    if (value.includes("part")) return JOB_TYPE_ENUM.PART_TIME;
    if (value.includes("contract") || value.includes("temp")) return JOB_TYPE_ENUM.CONTRACT;
    if (value.includes("intern")) return JOB_TYPE_ENUM.INTERNSHIP;
    if (value.includes("season")) return JOB_TYPE_ENUM.SEASONAL;
    return JOB_TYPE_ENUM.FULL_TIME;
};

const normalizeWorkPlaceType = (raw?: string): string => {
    const value = (raw || "").toLowerCase();
    if (value.includes("remote") || value.includes("telework") || value.includes("work from home")) {
        return WORK_PLACE_ENUM.REMOTE;
    }
    if (value.includes("hybrid")) return WORK_PLACE_ENUM.HYBRID;
    return WORK_PLACE_ENUM.ONSITE;
};

const toPlainExtract = (text: string, maxLen = 500): string => {
    return text.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, maxLen);
};

async function upsertExternalJobs(records: ExternalJobRecord[]) {
    if (records.length === 0) {
        return { inserted: 0, skipped: 0 };
    }

    const botUserId = await ensureSovereignBotUser();
    const now = new Date();
    let inserted = 0;
    let skipped = 0;

    for (const record of records) {
        const result = await JobModel.updateOne(
            {
                externalSource: record.externalSource,
                externalId: record.externalId,
            },
            {
                $setOnInsert: {
                    jobTitle: record.jobTitle,
                    jobTitleExtract: record.jobTitle.slice(0, 200),
                    jobType: normalizeJobType(record.jobType),
                    workPlaceType: normalizeWorkPlaceType(record.workPlaceType),
                    jobLocation: record.jobLocation || "",
                    internalJobLocation: {
                        country: record.country || "United States",
                        state: record.state || "",
                        city: record.city || "",
                    },
                    jobDescription: record.jobDescription,
                    jobDescriptionExtract: toPlainExtract(record.jobDescription),
                    jobSalaryFrom: record.jobSalaryFrom,
                    jobSalaryTo: record.jobSalaryTo,
                    externalSource: record.externalSource,
                    externalId: record.externalId,
                    externalApplyUrl: record.externalApplyUrl || "",
                    hr: botUserId,
                    companyName: record.companyName || "Unknown Employer",
                    lastActiveDate: now,
                    status: JOB_STATUS_ENUM.PENDING,
                },
            },
            { upsert: true }
        );

        if (result.upsertedCount > 0) {
            inserted += 1;
        } else {
            skipped += 1;
        }
    }

    return { inserted, skipped };
}

export async function ingestUsaJobs() {
    const apiKey = process.env.USAJOBS_API_KEY;
    const email = process.env.USAJOBS_EMAIL;
    if (!apiKey || !email) {
        console.log("[jobIngest] Skipping USAJOBS: USAJOBS_API_KEY or USAJOBS_EMAIL not set.");
        return { inserted: 0, skipped: 0, enabled: false };
    }

    const keyword = process.env.USAJOBS_KEYWORD || "";
    const resultsPerPage = process.env.USAJOBS_RESULTS_PER_PAGE || "50";
    const url = new URL("https://data.usajobs.gov/api/Search");
    url.searchParams.set("ResultsPerPage", resultsPerPage);
    if (keyword) {
        url.searchParams.set("Keyword", keyword);
    }

    const response = await fetch(url.toString(), {
        headers: {
            "Authorization-Key": apiKey,
            "User-Agent": email,
            Host: "data.usajobs.gov",
        },
    });

    if (!response.ok) {
        throw new Error(`USAJOBS API error: ${response.status} ${response.statusText}`);
    }

    const payload = (await response.json()) as any;
    const items: any[] = payload?.SearchResult?.SearchResultItems || [];

    const records: ExternalJobRecord[] = items
        .map((item) => {
            const desc = item?.MatchedObjectDescriptor || {};
            const id = String(item?.MatchedObjectId || desc?.PositionID || "").trim();
            const title = String(desc?.PositionTitle || "").trim();
            if (!id || !title) return null;

            const loc = desc?.PositionLocation?.[0] || {};
            const rem = desc?.PositionRemuneration?.[0] || {};
            const summary = String(desc?.UserArea?.Details?.JobSummary || desc?.QualificationSummary || "").trim();
            const schedule = String(desc?.PositionSchedule?.[0]?.Name || "");
            const telework = String(desc?.UserArea?.Details?.TeleworkEligible || "");
            const salaryFrom = Number(rem?.MinimumRange);
            const salaryTo = Number(rem?.MaximumRange);

            return {
                externalSource: "usajobs" as const,
                externalId: id,
                externalApplyUrl: String(desc?.ApplyURI?.[0] || desc?.PositionURI || ""),
                jobTitle: title,
                companyName: String(desc?.OrganizationName || desc?.DepartmentName || "U.S. Federal Government"),
                jobDescription: summary || title,
                jobLocation: String(desc?.PositionLocationDisplay || loc?.LocationName || ""),
                city: String(loc?.CityName || ""),
                state: String(loc?.CountrySubDivisionCode || ""),
                country: String(loc?.CountryCode || "United States"),
                jobType: schedule,
                workPlaceType: telework === "true" ? "hybrid" : "onsite",
                jobSalaryFrom: Number.isFinite(salaryFrom) && salaryFrom > 0 ? salaryFrom : undefined,
                jobSalaryTo: Number.isFinite(salaryTo) && salaryTo > 0 ? salaryTo : undefined,
            };
        })
        .filter(Boolean) as ExternalJobRecord[];

    const counts = await upsertExternalJobs(records);
    return { ...counts, enabled: true };
}

export async function ingestSerpApiJobs() {
    const apiKey = process.env.SERPAPI_API_KEY;
    if (!apiKey) {
        console.log("[jobIngest] Skipping SerpApi: SERPAPI_API_KEY not set.");
        return { inserted: 0, skipped: 0, enabled: false };
    }

    const query = process.env.SERPAPI_QUERY || "remote jobs";
    const location = process.env.SERPAPI_LOCATION || "Michigan, United States";
    const url = new URL("https://serpapi.com/search.json");
    url.searchParams.set("engine", "google_jobs");
    url.searchParams.set("q", query);
    url.searchParams.set("location", location);
    url.searchParams.set("api_key", apiKey);

    const response = await fetch(url.toString());
    if (!response.ok) {
        throw new Error(`SerpApi error: ${response.status} ${response.statusText}`);
    }

    const payload = (await response.json()) as any;
    const jobs: any[] = payload?.jobs_results || [];

    const records: ExternalJobRecord[] = jobs
        .map((job) => {
            const id = String(job?.job_id || "").trim();
            const title = String(job?.title || "").trim();
            if (!id || !title) return null;

            const schedule = String(job?.detected_extensions?.schedule_type || "");
            const applyLink = String(job?.apply_options?.[0]?.link || job?.share_link || "");
            const rawLocation = String(job?.location || "");
            const isRemote = job?.detected_extensions?.work_from_home === true || rawLocation.toLowerCase().includes("remote");

            return {
                externalSource: "serpapi" as const,
                externalId: id,
                externalApplyUrl: applyLink,
                jobTitle: title,
                companyName: String(job?.company_name || "Unknown Employer"),
                jobDescription: String(job?.description || title),
                jobLocation: rawLocation,
                city: "",
                state: "",
                country: "United States",
                jobType: schedule,
                workPlaceType: isRemote ? "remote" : "onsite",
            };
        })
        .filter(Boolean) as ExternalJobRecord[];

    const counts = await upsertExternalJobs(records);
    return { ...counts, enabled: true };
}

export async function runExternalJobIngestCron() {
    const usa = await ingestUsaJobs();
    const serp = await ingestSerpApiJobs();
    console.log("[jobIngest] completed:", { usajobs: usa, serpapi: serp });
    return { usajobs: usa, serpapi: serp };
}
