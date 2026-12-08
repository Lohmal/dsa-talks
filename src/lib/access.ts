// Who sees what in the admin panel. Pure rules shared by the panel pages and every server
// action, so what the panel shows and what the server allows cannot disagree.
//
// Two gates: an admin sees a year (an Edition: an event year or one course survey) only if
//   1. its event is in one of the admin's boxes (departments), and
//   2. the year's list lets them in: everyone of the box except accessUserIds, or with
//      accessSelected only accessUserIds.
// Superadmins pass both gates everywhere. Taking a box away closes every year in it at once.

export type Role = "SUPERADMIN" | "ADMIN";
export type Viewer = { id: string; role: Role; departmentIds: string[] };
export type AccessList = { accessSelected?: boolean | null; accessUserIds: string[] };
type InBox = { departmentId?: string | null };

// Users saved without a role are admins (least access); bootstrap.ts gave the admins from
// before roles the superadmin role.
export const roleOf = (user: { role?: Role | null }): Role => user.role ?? "ADMIN";
export const isSuper = (viewer: Viewer) => viewer.role === "SUPERADMIN";

export const inBox = (viewer: Viewer, event: InBox) =>
  isSuper(viewer) || (!!event.departmentId && viewer.departmentIds.includes(event.departmentId));

export const onList = (viewer: Viewer, edition: AccessList) =>
  isSuper(viewer) || (edition.accessSelected ? edition.accessUserIds.includes(viewer.id) : !edition.accessUserIds.includes(viewer.id));

export const canSee = (viewer: Viewer, event: InBox, edition: AccessList) => inBox(viewer, event) && onList(viewer, edition);

// A superadmin's departmentIds are the boxes they chose to see in the panel's lists (none: all).
// Only a view: they still manage everything. For admins departmentIds are the boxes themselves.
export const shownTo = (viewer: Viewer, event: InBox) =>
  !isSuper(viewer) || viewer.departmentIds.length === 0 || viewer.departmentIds.includes(event.departmentId ?? "");

// Opening a new event, course or survey in a box. Samples change only through superadmins.
export const canCreateIn = (viewer: Viewer, box: { id: string; kind: string }) =>
  isSuper(viewer) || (box.kind !== "SAMPLES" && viewer.departmentIds.includes(box.id));

// Renaming an event or opening a new year of it: in its box and seeing one of its years.
// Deleting it removes every year, so that needs all of them.
export const canManageEvent = (viewer: Viewer, event: InBox, editions: AccessList[]) =>
  isSuper(viewer) || (inBox(viewer, event) && editions.some((edition) => onList(viewer, edition)));
export const canDeleteEvent = (viewer: Viewer, event: InBox, editions: AccessList[]) =>
  isSuper(viewer) || (inBox(viewer, event) && editions.every((edition) => onList(viewer, edition)));

// Adding, changing or removing another admin. An admin manages admins whose boxes all lie
// within their own, never superadmins and never themselves (their own name and password are
// changed through the same form, without the role and boxes).
export const canManageUser = (viewer: Viewer, target: { id: string; role?: Role | null; departmentIds: string[] }) =>
  isSuper(viewer) ||
  (roleOf(target) === "ADMIN" &&
    target.id !== viewer.id &&
    target.departmentIds.length > 0 &&
    target.departmentIds.every((id) => viewer.departmentIds.includes(id)));

// The list of a year as saved: the person saving it always stays in (an admin cannot lock
// themselves out of what they just made); only members of the box count.
export function accessList(
  viewer: Viewer,
  selected: boolean,
  picked: string[],
  members: string[],
): { accessSelected: boolean; accessUserIds: string[] } {
  const ids = [...new Set(picked)].filter((id) => members.includes(id));
  if (isSuper(viewer)) return { accessSelected: selected, accessUserIds: ids };
  return selected
    ? { accessSelected: true, accessUserIds: ids.includes(viewer.id) ? ids : [...ids, viewer.id] }
    : { accessSelected: false, accessUserIds: ids.filter((id) => id !== viewer.id) };
}
