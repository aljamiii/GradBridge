// MODEL: cached "what's near campus" results for the Survival Guide.
// The free OpenStreetMap services behind it are often overloaded, and Render's
// free instance forgets in-memory caches every time it sleeps — so a lookup
// that succeeded once is kept here and served instantly next time.
import mongoose from "mongoose";

const poiCacheSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true }, // rounded "lat,lng"
  places: { type: Object, required: true },
  source: { type: String, enum: ["overpass", "nominatim"], required: true },
  // MongoDB deletes the document once this time passes (TTL index).
  expiresAt: { type: Date, required: true, index: { expires: 0 } },
});

export default mongoose.model("PoiCache", poiCacheSchema);
