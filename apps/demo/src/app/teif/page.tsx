import { Checker } from "./checker";
import { CLEAN, MISTAKES } from "./samples";

export default function TeifPage() {
  return <Checker clean={CLEAN} mistakes={MISTAKES} />;
}
