interface IGuideSection {
  readonly heading: string;
  readonly paragraphs: readonly string[];
  readonly list?: readonly string[] | undefined;
}

interface IGuideQuestion {
  readonly question: string;
  readonly answer: string;
}

interface IGuideRelatedLink {
  readonly label: string;
  readonly path: string;
}

export interface IGuide {
  readonly slug: string;
  readonly title: string;
  readonly description: string;
  readonly answer: string;
  /** The days it came out and was last edited, such as 2026-11-14. */
  readonly published: string;
  readonly updated: string;
  readonly sections: readonly IGuideSection[];
  readonly questions: readonly IGuideQuestion[];
  readonly related: readonly IGuideRelatedLink[];
}
