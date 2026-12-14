import { Action, ActionPanel, Icon, List, open } from "@raycast/api";
import { readFileSync } from "fs";
import { homedir } from "os";
import { join } from "path";

type Item = { id: string; title: string; subtitle?: string; kind: "beside" | "mdcalc"; url?: string; keywords?: string };

// BeSide writes this list each time it starts (built-in calculators + the MDCalc index).
const FILE = join(homedir(), "Library/Application Support/BeSide/calculators.json");

function load(): Item[] {
  try {
    return JSON.parse(readFileSync(FILE, "utf8")).items ?? [];
  } catch {
    return [];
  }
}

export default function Command() {
  const items = load();
  if (!items.length) {
    return (
      <List>
        <List.EmptyView icon={Icon.Calculator} title="Open BeSide once" description="BeSide saves its calculator list when it starts. Open BeSide, then run this command again." />
      </List>
    );
  }
  const row = (i: Item) => (
    <List.Item
      key={i.id}
      title={i.title}
      subtitle={i.subtitle}
      keywords={(i.keywords ?? "").split(/\s+/).filter(Boolean)}
      icon={i.kind === "beside" ? Icon.Calculator : Icon.Globe}
      accessories={[{ tag: i.kind === "beside" ? "BeSide" : "MDCalc" }]}
      actions={
        <ActionPanel>
          <Action title="Open in BeSide" icon={Icon.Sidebar} onAction={() => open(`beside://${i.kind === "beside" ? "calc" : "mdcalc"}/${i.id}`)} />
          {i.url ? <Action.OpenInBrowser url={i.url} /> : null}
          <Action.CopyToClipboard title="Copy Name" content={i.title} />
        </ActionPanel>
      }
    />
  );
  return (
    <List searchBarPlaceholder={`Search ${items.length} clinical calculators…`}>
      <List.Section title="Built into BeSide">{items.filter((i) => i.kind === "beside").map(row)}</List.Section>
      <List.Section title="MDCalc (opens in the BeSide panel)">{items.filter((i) => i.kind === "mdcalc").map(row)}</List.Section>
    </List>
  );
}
