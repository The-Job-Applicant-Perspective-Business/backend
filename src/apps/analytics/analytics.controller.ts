import AnalyticsModel from "../../models/analytics.model.js";
import {
  COMPANY_STATUS_ENUM,
  JOB_STATUS_ENUM,
  REVIEW_STATUS_ENUM,
  USER_ROLE_ENUM,
} from "../../utils/enums.utils.js";
import JobModel from "../../models/job.model.js";
import { getUsDateStringWithoutTime } from "../../utils/date.utils.js";
import UserModel from "../../models/user.model.js";
import ReviewCompanyModel from "../../models/reviewCompany.model.js";
import ReviewModel from "../../models/review.model.js";
import {
  AddAnalyticsQueue,
  IncrementPageViewCount,
} from "./analytics.service.js";
import {
  fetchGa4DailyViews,
  isGa4Configured,
} from "../../utils/ga4.utils.js";

const buildDateRangeList = (startStr: string, endStr: string): string[] => {
  const startParts = startStr.split("-").map(Number);
  const endParts = endStr.split("-").map(Number);

  if (startParts.length !== 3 || endParts.length !== 3) {
    return [endStr];
  }

  const startUtc = Date.UTC(startParts[0], startParts[1] - 1, startParts[2]);
  const endUtc = Date.UTC(endParts[0], endParts[1] - 1, endParts[2]);

  if (Number.isNaN(startUtc) || Number.isNaN(endUtc) || startUtc > endUtc) {
    return [endStr];
  }

  const dates: string[] = [];
  const dayMs = 24 * 60 * 60 * 1000;
  for (let cursor = startUtc; cursor <= endUtc; cursor += dayMs) {
    dates.push(new Date(cursor).toISOString().split("T")[0]);
  }
  return dates;
};

async function AddAnalytics(req, res) {
  const { userId, pageType, jobId } = req.body;
  AddAnalyticsQueue(IncrementPageViewCount, [{ userId, pageType, jobId }]);
  return res.status(200).json({
    success: true,
    data: null,
    message: "Analytics added successfully",
  });
}

async function GetViewsCount(req, res) {
  const d = req.query;
  const dateBegin = getUsDateStringWithoutTime(
    d.startDate ? new Date(d.startDate) : new Date()
  );
  const dateEnd = getUsDateStringWithoutTime(
    d.endDate ? new Date(d.endDate) : new Date()
  );

  const mongoRows = await AnalyticsModel.find({
    analyticsDate: {
      $gte: dateBegin,
      $lte: dateEnd,
    },
  })
    .sort({ analyticsDate: 1 })
    .lean();

  const mongoByDate = new Map<
    string,
    {
      siteViews: number;
      jobPageViews: number;
      reviewPageViews: number;
      activeHrCount: number;
    }
  >();

  for (const row of mongoRows) {
    mongoByDate.set(row.analyticsDate, {
      siteViews: row.siteViews ?? 0,
      jobPageViews: row.jobPageViews ?? 0,
      reviewPageViews: row.reviewPageViews ?? 0,
      activeHrCount: row.activeHrCount ?? 0,
    });
  }

  let ga4ByDate: Awaited<ReturnType<typeof fetchGa4DailyViews>> | null = null;
  if (isGa4Configured()) {
    try {
      ga4ByDate = await fetchGa4DailyViews(dateBegin, dateEnd);
    } catch (error) {
      console.error("[GetViewsCount] GA4 Data API query failed, falling back to MongoDB:", error);
      ga4ByDate = null;
    }
  }

  const dateRange = buildDateRangeList(dateBegin, dateEnd);
  let totalSiteViews = 0;
  let totalJobPageViews = 0;
  let totalReviewPageViews = 0;

  const datewiseViews = dateRange.map((analyticsDate) => {
    const mongoDay = mongoByDate.get(analyticsDate);
    const ga4Day = ga4ByDate ? ga4ByDate.get(analyticsDate) : undefined;

    const siteViews = ga4Day ? ga4Day.siteViews : (mongoDay?.siteViews ?? 0);
    const jobPageViews = ga4Day ? ga4Day.jobPageViews : (mongoDay?.jobPageViews ?? 0);
    const reviewPageViews = ga4Day ? ga4Day.reviewPageViews : (mongoDay?.reviewPageViews ?? 0);
    const activeHrCount = mongoDay?.activeHrCount ?? 0;

    totalSiteViews += siteViews;
    totalJobPageViews += jobPageViews;
    totalReviewPageViews += reviewPageViews;

    return {
      analyticsDate,
      siteViews,
      jobPageViews,
      reviewPageViews,
      activeHrCount,
    };
  });

  const totalHrCount = await UserModel.countDocuments({
    role: USER_ROLE_ENUM.HR,
  });

  const activeHrCount = await UserModel.countDocuments({
    role: USER_ROLE_ENUM.HR,
    lastHrActivity: {
      $gte: dateBegin,
      $lte: dateEnd,
    },
  });

  const analyticsObject = {
    datewiseViews,
    websiteViews: {
      siteViews: totalSiteViews,
      jobPageViews: totalJobPageViews,
      reviewPageViews: totalReviewPageViews,
    },
    totalHrCount,
    activeHrCount,
  };

  return res.status(200).json({
    success: true,
    data: analyticsObject,
    message: "Views count fetched successfully",
  });
}

async function GetPostsCount(req, res) {
  const companyCount = await ReviewCompanyModel.countDocuments({
    status: COMPANY_STATUS_ENUM.APPROVED,
  });
  const jobCount = await JobModel.countDocuments({
    status: JOB_STATUS_ENUM.ACTIVE,
  });
  const pendingJobCount = await JobModel.countDocuments({
    status: JOB_STATUS_ENUM.PENDING,
  });
  const reviewCount = await ReviewModel.countDocuments({
    status: REVIEW_STATUS_ENUM.ACTIVE,
  });
  const pendingReviewCount = await ReviewModel.countDocuments({
    status: {
      $in: [
        REVIEW_STATUS_ENUM.PENDING,
        REVIEW_STATUS_ENUM.PENDING_NEW_COMPANY,
      ],
    },
  });
  const data = {
    companyCount,
    jobCount,
    pendingJobCount,
    reviewCount,
    pendingReviewCount,
  };
  return res.status(200).json({
    success: true,
    data,
    message: "Posts count fetched successfully",
  });
}

export { AddAnalytics, GetViewsCount, GetPostsCount };