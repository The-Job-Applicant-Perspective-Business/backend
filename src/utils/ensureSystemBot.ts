import crypto from "node:crypto";
import UserModel from "../models/user.model.js";
import { USER_ROLE_ENUM } from "./enums.utils.js";

const SOVEREIGN_BOT_EMAIL = "sovereignbot@thejobapplicantperspective.com";

export async function ensureSovereignBotUser() {
    const existing = await UserModel.findOne({ email: SOVEREIGN_BOT_EMAIL }).lean();
    if (existing) {
        return existing._id;
    }

    const randomPassword = crypto.randomBytes(32).toString("hex");
    const created = await UserModel.create({
        email: SOVEREIGN_BOT_EMAIL,
        password: randomPassword,
        role: USER_ROLE_ENUM.HR,
        name: "sovereignbot",
        companyName: "External Job Board Ingest",
        location: "United States",
    });

    return created._id;
}
