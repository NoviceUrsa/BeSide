import { LaunchProps, open, closeMainWindow } from "@raycast/api";

export default async function Command(props: LaunchProps<{ arguments: { query: string } }>) {
  await closeMainWindow();
  await open(`beside://files?q=${encodeURIComponent(props.arguments.query.trim())}`);
}
