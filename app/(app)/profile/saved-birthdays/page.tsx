import { redirect } from "next/navigation";

// Saved birthdays now open inside the Birthdays screen.
export default function SavedBirthdaysRedirect() {
  redirect("/community/celebrations?view=saved");
}
