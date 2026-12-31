import { ListPage } from '@mu/ui';
import { CalculatorSection } from '../components/calculator-section';
import { SimulationSection } from '../components/simulation-section';

export const Page = () => (
  <ListPage
    title="Tính giá và thử mã ưu đãi"
    subtitle="Từ giá thu ra giá bán, từ giá bán ra giá web, và mức giảm mà lợi nhuận chịu được."
  >
    <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-2">
      <CalculatorSection />
      <SimulationSection />
    </div>
  </ListPage>
);
