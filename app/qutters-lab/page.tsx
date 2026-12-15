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
      intro="Lab spaces for hubs and institutions, where people learn by building. We are looking for the first places to host one."
      action={{ label: 'Host a lab', href: '#host' }}
      secondary={{ label: 'Take part', href: '#participate' }}
      sections={[
        { title: 'What happens in a lab', body: <p>Practical learning, prototyping and testing, with tools and materials from Qutlas.</p> },
        { title: 'Who can host', body: <p>Universities, colleges, technical institutions, innovation hubs and maker spaces.</p> },
      ]}
    >
      <LabInterestForms />
    </Page>
  );
}
