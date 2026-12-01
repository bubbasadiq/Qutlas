import ProjectConfigurator from '../ProjectConfigurator';

type ProjectPageProps = {
  searchParams: Promise<{ material?: string; startMode?: string; item?: string; need?: string }>;
};

export default async function ProjectPage({ searchParams }: ProjectPageProps) {
  const { material = 'unsure', startMode = 'description', item = '', need = '' } = await searchParams;
  return <ProjectConfigurator initialMaterial={material} initialStartMode={startMode} initialItemName={item} initialNeed={need} />;
}