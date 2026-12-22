import { redirect } from "next/navigation";

// Birthday contributions now open inside the Birthdays screen.
export default function BirthdayContributionsRedirect() {
  redirect("/community/celebrations?view=contributions");
}
