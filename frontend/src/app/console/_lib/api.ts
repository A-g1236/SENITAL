// Re-export of the existing Sentinel fetch helper so console pages don't
// need to know it lives under /admin/sentinel/. This keeps imports inside
// the console scoped to its own folder.
export { sentinelFetch } from "../../admin/sentinel/api";
