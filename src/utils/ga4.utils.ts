import { BetaAnalyticsDataClient } from "@google-analytics/data";

export interface Ga4DailyBucket {
  analyticsDate: string;
  siteViews: number;
  jobPageViews: number;
  reviewPageViews: number;
}

const getGa4Credentials = () => {
  const propertyId = (process.env.GA4_PROPERTY_ID ?? "").trim();
  const clientEmail = (process.env.GA4_CLIENT_EMAIL ?? "").trim();
  const rawPrivateKey = process.env.GA4_PRIVATE_KEY ?? "";
  const privateKey = rawPrivateKey.replace(/\\n/g, "\n").trim();

  return {
    propertyId,
    clientEmail,
    privateKey,
  };
};

export const isGa4Configured = (): boolean => {
  const creds = getGa4Credentials();
  return Boolean(creds.propertyId && creds.clientEmail && creds.privateKey);
};

const formatGa4Date = (yyyymmdd: string): string => {
  if (yyyymmdd.length !== 8) {
    return yyyymmdd;
  }
  return `${yyyymmdd.slice(0, 4)}-${yyyymmdd.slice(4, 6)}-${yyyymmdd.slice(6, 8)}`;
};

export const fetchGa4DailyViews = async (
  startDate: string,
  endDate: string
) => {
  const { propertyId, clientEmail, privateKey } = getGa4Credentials();
  const client = new BetaAnalyticsDataClient({
    credentials: {
      client_email: clientEmail,
      private_key: privateKey,
    },
  });

  const [response] = await client.runReport({
    property: `properties/${propertyId}`,
    dateRanges: [
      {
        startDate,
        endDate,
      },
    ],
    dimensions: [
      { name: "date" },
      { name: "pagePath" },
    ],
    metrics: [
      { name: "screenPageViews" },
    ],
  });

  const buckets = new Map<string, Ga4DailyBucket>();
  const rows = response.rows ?? [];

  for (const row of rows) {
    const dimValues = row.dimensionValues ?? [];
    const metricValues = row.metricValues ?? [];
    const rawDate = dimValues[0]?.value ?? "";
    const pagePath = (dimValues[1]?.value ?? "").toLowerCase();
    const views = Number(metricValues[0]?.value ?? 0);

    if (!rawDate || Number.isNaN(views)) {
      continue;
    }

    const isoDate = formatGa4Date(rawDate);
    const existing = buckets.get(isoDate) ?? {
      analyticsDate: isoDate,
      siteViews: 0,
      jobPageViews: 0,
      reviewPageViews: 0,
    };

    existing.siteViews += views;

    if (
      pagePath.includes("job") ||
      pagePath.includes("classified") ||
      pagePath.includes("career-fairs")
    ) {
      existing.jobPageViews += views;
    }

    if (
      pagePath.includes("review") ||
      pagePath.includes("hiring-feedback")
    ) {
      existing.reviewPageViews += views;
    }

    buckets.set(isoDate, existing);
  }

  return buckets;
};