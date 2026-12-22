import { Header } from '@/components/header';
import { Screen } from '@/components/screen';

export default function LockScreen() {
  return (
    <Screen scroll={false}>
      <Header title="Secure App Lock" />
    </Screen>
  );
}
