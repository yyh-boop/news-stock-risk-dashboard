type Props = {
  title: string;
};

export function PlaceholderModule({ title }: Props) {
  return (
    <section className="module placeholder-module" aria-label={title}>
      <h2 className="module-title">{title}</h2>
      <p className="placeholder-module-desc">
        该模块尚未接入，后续可在此承接评分矩阵、情景分析或预案库等内容。
      </p>
    </section>
  );
}
