import { Router } from "express";
import validateMiddleware from "../middlewares/validateMiddleware.js";
import {
  createRecapSchema,
  updateActualSchema,
} from "../validators/recapValidator.js";
import {
  saveRecap,
  getRecaps,
  updateRecapActual,
  deleteRecap,
} from "../controllers/recapController.js";

const router = Router();

router.post("/", validateMiddleware(createRecapSchema), saveRecap);
router.get("/", getRecaps);
router.patch(
  "/:tanggal",
  validateMiddleware(updateActualSchema),
  updateRecapActual,
);
router.delete("/:tanggal", deleteRecap);

export default router;
