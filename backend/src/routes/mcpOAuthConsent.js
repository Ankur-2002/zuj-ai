import { Router } from "express";
import { requireAuth } from "../middleware/auth.js";
import { completeConsent, getConsentDetails } from "../domains/mcpOAuth/mcpConsentService.js";
import { toHttpError } from "../lib/errors.js";

const router = Router();

router.get("/consent/:ticket", requireAuth, async (req, res) => {
  try {
    const details = await getConsentDetails(req.params.ticket, req.user._id);
    res.json(details);
  } catch (err) {
    toHttpError(err, res);
  }
});

router.post("/consent/:ticket", requireAuth, async (req, res) => {
  const allow = req.body?.allow === true;
  try {
    const { redirectUrl } = await completeConsent(
      req.params.ticket,
      req.user._id,
      allow
    );
    res.json({ redirectUrl });
  } catch (err) {
    toHttpError(err, res);
  }
});

export default router;