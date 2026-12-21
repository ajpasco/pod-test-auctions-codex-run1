import { LotDetails, type LotPageProps } from "../../../../../components/lots/LotDetails";

export default function CatalogLot(props: LotPageProps) {
  return <LotDetails {...props} overlay />;
}
