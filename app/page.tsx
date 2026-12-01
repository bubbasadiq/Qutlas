import Link from 'next/link';
import { materials } from './site-data';

const steps = [
  ['01', 'Start anywhere', 'Choose a material, share a drawing, or describe the thing you want to make.'],
  ['02', 'Define the requirement', 'Add dimensions, grade or quality where known, quantity and intended use.'],
  ['03', 'Review the details', 'We review the request and confirm what can be supplied or made, along with price and timing.'],
  ['04', 'Make it real', 'Proceed when the scope, price, delivery and production details are agreed.'],
];

const useCases = [
  { number: '01', title: 'Construction & architecture', text: 'Materials, made-to-measure parts and project requirements.', tag: 'Build' },
  { number: '02', title: 'Robotics & mechanics', text: 'Frames, brackets, plates, housings and mechanical components.', tag: 'Engineer' },
  { number: '03', title: 'Product design', text: 'Turn a sketch, prototype or product idea into a clear request.', tag: 'Develop' },
  { number: '04', title: 'Furniture & interiors', text: 'Material forms and components for furniture, fittings and spaces.', tag: 'Design' },
  { number: '05', title: 'Makers & inventors', text: 'Start with what you know, even if you do not have a finished drawing.', tag: 'Explore' },
  { number: '06', title: 'Repair & small industry', text: 'Find material and parts for maintenance, modification and practical work.', tag: 'Repair' },
];

export default function Home() {
  return <main>
    <section className="hero-band" aria-labelledby="hero-title">
      <div className="hero-copy"><h1 id="hero-title">Materials, cut to fit<br /><em>your project.</em></h1><p>Request steel, wood or granite, supplied to size or customised to your needs.</p><div className="hero-actions"><Link className="primary-button" href="/project">Request a quote</Link><Link className="text-action" href="/materials">Explore materials</Link></div></div>
      <figure className="hero-image"><img src="https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b4/Mechanical_workshop.jpg/1280px-Mechanical_workshop.jpg" alt="Working fabrication shop with materials and equipment." /></figure>
    </section>

    <section className="section materials-section" id="materials" aria-labelledby="materials-title"><div className="section-heading"><div><p className="eyebrow">Choose a starting point</p><h2 id="materials-title">What are you working with?</h2></div><p>Choose a material and tell us what you need. We review availability, cutting and delivery before providing a quotation.</p></div><div className="material-grid">{materials.map((material, index) => <Link className={`material-card material-card-${material.id}`} href={`/materials/${material.id}`} key={material.id}><div className="material-photo"><img src={material.image} alt={material.alt} loading={index > 0 ? 'lazy' : 'eager'} /><span className="material-number">0{index + 1}</span></div><div className="material-copy"><div className="material-title-row"><h3>{material.name}</h3></div><p>{material.description}</p><small>{material.detail}</small><span className="material-link">Explore {material.name}</span></div></Link>)}</div><div className="section-tail-link"><Link className="text-action" href="/materials">Browse material examples</Link></div></section>

    <section className="use-cases-section section" aria-labelledby="use-cases-title"><div className="section-heading"><div><p className="eyebrow">Made for different kinds of work</p><h2 id="use-cases-title">Whatever you are trying to make.</h2></div><p>Qutlas is not limited to one trade. The starting point is your requirement, the material and the thing you want to create.</p></div><div className="use-cases-grid">{useCases.map((item) => <article className="use-case" key={item.number}><span className="use-case-number">{item.number} / {item.tag}</span><h3>{item.title}</h3><p>{item.text}</p><a href="/project" aria-label={`Start a project for ${item.title}`}>Start a request</a></article>)}</div></section>

    <section className="start-section" id="start" aria-labelledby="start-title"><div className="section-heading"><div><p className="eyebrow">No perfect brief required</p><h2 id="start-title">Start with what you have.</h2></div><p>A drawing helps, but it is not a prerequisite. You can describe the idea and build the specification as you go.</p></div><div className="start-grid"><a className="start-route" href="/project?startMode=drawing"><span className="route-icon" aria-hidden="true">01</span><div><h3>I have a drawing or design</h3><p>Share a drawing, reference image or project file and tell us what you need made.</p></div><span className="route-action">Start with a file</span></a><a className="start-route" href="/project?startMode=description"><span className="route-icon" aria-hidden="true">02</span><div><h3>I have an idea or requirement</h3><p>Describe the part or project in plain language. Add dimensions and quantity when you know them.</p></div><span className="route-action">Describe it</span></a></div></section>

    <section className="how-section section" id="how-it-works" aria-labelledby="how-title"><div className="how-intro"><p className="eyebrow">A clear process</p><h2 id="how-title">From a requirement to a result.</h2><p>We separate your initial idea from the details that must be confirmed before anything is ordered or made.</p><a className="text-action" href="/how-it-works">How Qutlas works</a></div><ol className="steps-list">{steps.map(([number, title, description]) => <li key={number}><span className="step-number">{number}</span><div><h3>{title}</h3><p>{description}</p></div></li>)}</ol></section>

    <section className="business-band" id="business" aria-labelledby="business-title"><div className="business-mark" aria-hidden="true">Q.</div><div className="business-copy"><p className="eyebrow">For teams and organisations</p><h2 id="business-title">Bring the whole requirement together.</h2><p>For procurement teams, workshops, design studios, manufacturers and project leads. Organise materials, components and custom work around one clear brief.</p></div><div className="business-actions"><a className="light-button" href="/business">Explore business requests</a></div></section>

    <section className="final-cta section"><div><p className="eyebrow">Start anywhere</p><h2>What do you want to make?</h2><p>Choose a material, share a drawing, or tell us what you have in mind.</p></div><div className="final-actions"><Link className="primary-button" href="/project">Request a quote</Link><Link className="text-action" href="/materials">Explore materials</Link></div></section>
  </main>;
}
