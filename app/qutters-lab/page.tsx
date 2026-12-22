import Page from '../PageFrame';
import LabInterestForms from './LabInterestForms';

export const metadata = {
  title: 'Qutters Lab | Qutlas',
  description: 'Lab spaces for hubs and institutions, where people learn by building.',
};

export default function QuttersLabPage() {
  return (
    <Page
      title="Qutters Lab"
      intro="Places where people learn by building. We are looking for the first hosts."
    >
      <LabInterestForms />
    </Page>
  );
}
