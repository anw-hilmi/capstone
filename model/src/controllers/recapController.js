import response from "../utils/response.js";
import { NotFoundError } from "../exceptions/index.js";
import {
  upsertRecap,
  findAllRecaps,
  updateActualByTanggal,
  deleteRecapByTanggal,
} from "../repositories/recapRepository.js";

export async function saveRecap(req, res, next) {
  try {
    const data = await upsertRecap(req.validated);
    return response(res, 201, "Rekap prediksi berhasil disimpan.", data);
  } catch (err) {
    next(err);
  }
}

export async function getRecaps(req, res, next) {
  try {
    const data = await findAllRecaps();
    return response(res, 200, "Daftar rekap prediksi berhasil diambil.", data);
  } catch (err) {
    next(err);
  }
}

export async function updateRecapActual(req, res, next) {
  try {
    const { tanggal } = req.params;
    const { actual_grams, feedback = null } = req.validated;
    const updated = await updateActualByTanggal(
      tanggal,
      actual_grams,
      feedback,
    );
    if (!updated) {
      throw new NotFoundError(
        `Rekap untuk tanggal ${tanggal} tidak ditemukan.`,
      );
    }

    return response(res, 200, "Hasil asli berhasil diperbarui.", updated);
  } catch (err) {
    next(err);
  }
}

export async function deleteRecap(req, res, next) {
  try {
    const { tanggal } = req.params;
    const deleted = await deleteRecapByTanggal(tanggal);
    if (!deleted) {
      throw new NotFoundError(
        `Rekap untuk tanggal ${tanggal} tidak ditemukan.`,
      );
    }

    return response(res, 200, "Rekap berhasil dihapus.", null);
  } catch (err) {
    next(err);
  }
}
