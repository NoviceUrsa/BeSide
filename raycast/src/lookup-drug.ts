import { LaunchProps, open, closeMainWindow } from "@raycast/api";

export default async function Command(props: LaunchProps<{ arguments: { drug: string } }>) {
  await closeMainWindow();
  await open(`beside://refs?q=${encodeURIComponent(props.arguments.drug.trim())}`);
}
