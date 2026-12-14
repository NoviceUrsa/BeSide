import { LaunchProps, open, closeMainWindow, showHUD } from "@raycast/api";

export default async function Command(props: LaunchProps<{ arguments: { title: string } }>) {
  await closeMainWindow();
  await open(`beside://todo/add?title=${encodeURIComponent(props.arguments.title.trim())}`);
  await showHUD("Added to BeSide");
}
