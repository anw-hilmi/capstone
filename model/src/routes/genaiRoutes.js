import { Router } from "express";
import { handleInsight } from "../controllers/genaiController.js";

const router = Router();
router.post("/insight", handleInsight);

export default router;
