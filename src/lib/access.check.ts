// The access rules of src/lib/access.ts. Run: npx tsx src/lib/access.check.ts (prints "access ok").
import assert from "node:assert/strict";
import { shownTo, accessList, canCreateIn, canDeleteEvent, canManageEvent, canManageUser, canSee, roleOf, type Viewer } from "./access";

const sup: Viewer = { id: "s", role: "SUPERADMIN", departmentIds: [] };
const dsa: Viewer = { id: "a", role: "ADMIN", departmentIds: ["DSA"] };
const both: Viewer = { id: "b", role: "ADMIN", departmentIds: ["DSA", "EVT"] };
const all = { accessSelected: false, accessUserIds: [] as string[] };

// gate 1: box
assert.equal(canSee(dsa, { departmentId: "DSA" }, all), true);
assert.equal(canSee(dsa, { departmentId: "EVT" }, all), false);
assert.equal(canSee(dsa, { departmentId: null }, all), false);
assert.equal(canSee(sup, { departmentId: null }, all), true);
// gate 2: list
assert.equal(canSee(dsa, { departmentId: "DSA" }, { accessSelected: false, accessUserIds: ["a"] }), false); // excluded
assert.equal(canSee(dsa, { departmentId: "DSA" }, { accessSelected: true, accessUserIds: ["b"] }), false); // not selected
assert.equal(canSee(dsa, { departmentId: "DSA" }, { accessSelected: true, accessUserIds: ["a"] }), true);
assert.equal(canSee(sup, { departmentId: "DSA" }, { accessSelected: true, accessUserIds: [] }), true);
// listed but box taken away: nothing
assert.equal(canSee({ ...dsa, departmentIds: [] }, { departmentId: "DSA" }, { accessSelected: true, accessUserIds: ["a"] }), false);

// creating
assert.equal(canCreateIn(dsa, { id: "DSA", kind: "COURSES" }), true);
assert.equal(canCreateIn(dsa, { id: "EVT", kind: "EVENTS" }), false);
assert.equal(canCreateIn({ ...dsa, departmentIds: ["SMP"] }, { id: "SMP", kind: "SAMPLES" }), false);
assert.equal(canCreateIn(sup, { id: "SMP", kind: "SAMPLES" }), true);

// events
const hidden = { accessSelected: true, accessUserIds: [] };
assert.equal(canManageEvent(dsa, { departmentId: "DSA" }, [hidden, all]), true);
assert.equal(canManageEvent(dsa, { departmentId: "DSA" }, [hidden]), false);
assert.equal(canDeleteEvent(dsa, { departmentId: "DSA" }, [hidden, all]), false);
assert.equal(canDeleteEvent(dsa, { departmentId: "DSA" }, [all]), true);

// users
assert.equal(roleOf({}), "ADMIN");
assert.equal(canManageUser(both, { id: "x", role: "ADMIN", departmentIds: ["DSA"] }), true);
assert.equal(canManageUser(dsa, { id: "x", role: "ADMIN", departmentIds: ["DSA", "EVT"] }), false);
assert.equal(canManageUser(both, { id: "x", role: "SUPERADMIN", departmentIds: [] }), false);
assert.equal(canManageUser(dsa, { id: "a", role: "ADMIN", departmentIds: ["DSA"] }), false); // self
assert.equal(canManageUser(dsa, { id: "x", departmentIds: [] }), false);
assert.equal(canManageUser(sup, { id: "y", role: "SUPERADMIN", departmentIds: [] }), true);

// lists keep the person saving them in, and only box members
assert.deepEqual(accessList(dsa, false, ["a", "x", "zz"], ["a", "x"]), { accessSelected: false, accessUserIds: ["x"] });
assert.deepEqual(accessList(dsa, true, ["x"], ["a", "x"]), { accessSelected: true, accessUserIds: ["x", "a"] });
assert.deepEqual(accessList(sup, true, ["x"], ["a", "x"]), { accessSelected: true, accessUserIds: ["x"] });
// superadmins: departmentIds only choose what the lists show (none: everything)
assert.equal(shownTo(sup, { departmentId: "EVT" }), true);
assert.equal(shownTo({ ...sup, departmentIds: ["DSA"] }, { departmentId: "EVT" }), false);
assert.equal(shownTo({ ...sup, departmentIds: ["DSA"] }, { departmentId: "DSA" }), true);
assert.equal(canSee({ ...sup, departmentIds: ["DSA"] }, { departmentId: "EVT" }, all), true); // still allowed
assert.equal(shownTo(dsa, { departmentId: "EVT" }), true); // admins: not a filter

console.log("access ok");
