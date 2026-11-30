import { Plugin, ItemView, WorkspaceLeaf } from 'obsidian';
import { scanRepo, checkClaims, suggest, buildReport, toMarkdown } from 'docpilot';

const VIEW_TYPE = 'docpilot-freshness';

export default class DocPilotPlugin extends Plugin {
  async onload(): Promise<void> {
    this.registerView(VIEW_TYPE, (leaf) => new DocPilotView(leaf, this.app));
    this.addRibbonIcon('file-search', 'DocPilot freshness', () => this.activateView());
    this.addCommand({
      id: 'open-docpilot',
      name: 'Open DocPilot freshness panel',
      callback: () => this.activateView(),
    });
  }

  async activateView(): Promise<void> {
    const leaf = this.app.workspace.getLeavesOfType(VIEW_TYPE)[0] ?? this.app.workspace.getRightLeaf(false);
    if (!leaf) return;
    await leaf.setViewState({ type: VIEW_TYPE, active: true });
    this.app.workspace.revealLeaf(leaf);
  }
}

class DocPilotView extends ItemView {
  constructor(leaf: WorkspaceLeaf, private app: any) {
    super(leaf);
  }

  getViewType(): string {
    return VIEW_TYPE;
  }

  getDisplayText(): string {
    return 'DocPilot';
  }

  async onOpen(): Promise<void> {
    this.render('Loading…');
    try {
      const root = (this.app as any).vault?.adapter?.basePath ?? '.';
      const scanned = await scanRepo(root);
      const checked = await checkClaims(scanned);
      const suggestions = await suggest(checked);
      const report = buildReport(checked, suggestions);
      this.render(toMarkdown(report));
    } catch (err) {
      this.render(`DocPilot error: ${(err as Error).message}`);
    }
  }

  async onClose(): Promise<void> {
    this.containerEl.empty();
  }

  private render(markdown: string): void {
    const el = this.containerEl.children[1] as HTMLElement;
    el.empty();
    el.createEl('pre', { text: markdown });
  }
}
