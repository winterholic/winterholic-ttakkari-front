/** Only split the simple generated "#n (key=value, key=value)" format.
 * Hand-authored labels and complex parameter values remain literal. */
export function ConfigurationLabel({ label }: { label: string }) {
  const generated = label.match(/^(#\d+) \(([\w.-]+=[^(),=]+(?:, [\w.-]+=[^(),=]+)*)\)$/);
  if (!generated) return <span className="rs-cfg">{label}</span>;
  const [, index, params] = generated;
  return <span className="rs-cfg rs-cfg--structured">
    <span className="rs-cfg__index">{index}</span>
    <span className="rs-cfg__separator"> (</span>
    {params.split(', ').map((param, i) => {
      const [key, value] = param.split('=');
      return <span key={i} className="rs-cfg__param">
        {i > 0 && <span className="rs-cfg__separator">, </span>}{key}=<wbr />{value}
      </span>;
    })}
    <span className="rs-cfg__separator">)</span>
  </span>;
}
