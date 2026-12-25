import { allow } from "../erp/staff.ts";

/** Only signed-in staff with this permission may continue: adminAuth("menu.manage"). */
export { allow, again } from "../erp/staff.ts";

/** Any signed-in staff member. */
export default allow();
