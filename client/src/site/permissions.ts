/** Website editors: admins, or staff an admin flagged as contentEditor.
 *  Kept apart from siteUtils so the staff app can import it without DOMPurify. */
export function canEditContent(user: any): boolean {
  return Boolean(user && (user.role === "admin" || user.contentEditor === true));
}
