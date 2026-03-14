import { Router, type IRouter } from "express";
import healthRouter from "./health.js";
import smtpRouter from "./smtp.js";
import campaignsRouter from "./campaigns.js";

const router: IRouter = Router();

router.use(healthRouter);
router.use(smtpRouter);
router.use(campaignsRouter);

export default router;
