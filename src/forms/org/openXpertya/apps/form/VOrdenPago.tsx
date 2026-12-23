import OprcWindow from "../../../../shared/OprcWindow";
import type { FormProps } from "../../../../types";

export default function VOrdenPago(props: FormProps) {
  return <OprcWindow {...props} receipt={false} />;
}
