export type C152EmptyDataFormat = "full" | "thousands" | "arm";

export function resolveEmptyData(weightText: string, valueText: string, format: C152EmptyDataFormat, maxWeight: number){
  const weight=Number(weightText);
  const value=Number(valueText);
  const moment=format==="arm"?weight*value:format==="thousands"?value*1000:value;
  const cg=moment/weight;
  const valid=weightText.trim()!==""&&valueText.trim()!==""&&Number.isFinite(weight)&&weight>=800&&weight<=maxWeight&&Number.isFinite(moment)&&moment>0&&Number.isFinite(cg)&&cg>=29&&cg<=40;
  return {weight,moment,cg,valid};
}
