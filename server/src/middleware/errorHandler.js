// Central error handler: any error thrown in a controller lands here,
// so every error response has the same shape.
//
// Messages meant for users carry a statusCode (see e.g. chat.controller.js).
// Anything else is an unexpected failure: it is logged in full, but the user
// gets a plain sentence, not a stack-trace fragment or a raw upstream payload
// (a Gemini outage used to surface as a block of JSON).
const errorHandler = (err, req, res, next) => {
  console.error(err.stack ?? err);

  if (err.statusCode) {
    return res.status(err.statusCode).json({ success: false, message: err.message });
  }
  if (err.name === "ValidationError") {
    const first = Object.values(err.errors ?? {})[0]?.message;
    return res.status(400).json({ success: false, message: first || "Some of the details you entered are not valid." });
  }
  if (err.name === "CastError") {
    return res.status(400).json({ success: false, message: "That link or id is not valid." });
  }
  if (err.type === "entity.too.large") {
    return res.status(413).json({ success: false, message: "That request is too large." });
  }
  if (err.type === "entity.parse.failed") {
    return res.status(400).json({ success: false, message: "The request body is not valid JSON." });
  }
  // Gemini free tier out of quota / overloaded, or an upstream timeout: this
  // is temporary and not the user's fault, so say so (503), not "went wrong".
  const upstream = err.status ?? err.code;
  if (
    upstream === 429 || upstream === 503 ||
    err.name === "AbortError" || err.name === "TimeoutError" ||
    /RESOURCE_EXHAUSTED|UNAVAILABLE|overloaded|quota/i.test(String(err.message ?? ""))
  ) {
    return res.status(503).json({ success: false, message: "The free AI service is busy right now. Please try again in a minute." });
  }
  res.status(500).json({ success: false, message: "Something went wrong on our side. Please try again in a minute." });
};

export default errorHandler;
