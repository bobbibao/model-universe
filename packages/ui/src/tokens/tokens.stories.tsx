import type { Meta, StoryObj } from '@storybook/react-vite';

interface ITokenSwatchProps {
  readonly name: string;
  readonly value: string;
  readonly className: string;
}

const TokenSwatch = ({ name, value, className }: ITokenSwatchProps) => (
  <div className="flex items-center gap-3 rounded-card border border-line bg-surface p-3 shadow-mu-sm">
    <span className={`h-10 w-10 shrink-0 rounded-control border border-line ${className}`} aria-hidden="true" />
    <div className="min-w-0">
      <p className="text-sm font-semibold text-ink">{name}</p>
      <p className="text-xs text-muted">{value}</p>
    </div>
  </div>
);

const TokensOverview = () => (
  <div className="space-y-6 bg-paper p-6 text-ink">
    <section className="space-y-3">
      <h2 className="text-title-sm font-semibold text-navy-950">Brand Palette</h2>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <TokenSwatch name="Brand Emerald" value="#087F5B" className="bg-brand" />
        <TokenSwatch name="Brand Deep" value="#066A4C" className="bg-brand-deep" />
        <TokenSwatch name="Brand Glow" value="#3BC79A" className="bg-brand-glow" />
        <TokenSwatch name="Brand Soft" value="#E2F1EA" className="bg-brand-soft" />
        <TokenSwatch name="Navy 950" value="#102A43" className="bg-navy-950" />
        <TokenSwatch name="Navy 900" value="#173654" className="bg-navy-900" />
        <TokenSwatch name="Champagne Gold" value="#D4AF65" className="bg-gold" />
        <TokenSwatch name="Cream Paper" value="#F5F1E8" className="bg-paper" />
        <TokenSwatch name="Sale Price Red" value="#C2331B" className="bg-sale" />
        <TokenSwatch name="Success" value="#219653" className="bg-success" />
        <TokenSwatch name="Warning" value="#FFA70B" className="bg-warning" />
        <TokenSwatch name="Danger" value="#D34053" className="bg-danger" />
      </div>
    </section>
  </div>
);

const meta = {
  title: 'Tokens/BrandTheme',
  component: TokensOverview,
} satisfies Meta<typeof TokensOverview>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Palette: Story = {};
