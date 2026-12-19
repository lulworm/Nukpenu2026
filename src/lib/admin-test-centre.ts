import { cookies } from "next/headers";

export const ADMIN_TEST_CENTRE_COOKIE = "ec_admin_test_centre";

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function readAdminTestCentreId(): Promise<string | null> {
  const jar = await cookies();
  const value = jar.get(ADMIN_TEST_CENTRE_COOKIE)?.value ?? "";
  return UUID.test(value) ? value : null;
}
