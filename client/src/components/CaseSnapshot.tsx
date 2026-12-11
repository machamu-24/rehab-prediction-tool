import { ONSET_DAY_ALIASES, ONSET_DAY_FIELD } from "@/lib/patientFields";
import type { FimFormInputs } from "@shared/patientFimTotals";

type PatientValue = FimFormInputs[string];
type SnapshotValue = { label: string; value?: string; note?: string };

function valueWithUnit(value: PatientValue, unit = "") {
  if (typeof value === "number" && Number.isFinite(value))
    return `${value}${unit}`;
  if (typeof value === "string" && value.trim())
    return `${value.trim()}${unit}`;
}

function fimSnapshot(
  label: string,
  total: PatientValue,
  motor: PatientValue,
  cognitive: PatientValue
): SnapshotValue {
  const totalText = valueWithUnit(total, "点");
  const motorText = valueWithUnit(motor, "点");
  const cognitiveText = valueWithUnit(cognitive, "点");
  const components = [
    motorText && `運動 ${motorText}`,
    cognitiveText && `認知 ${cognitiveText}`,
  ]
    .filter(Boolean)
    .join("・");
  return {
    label: totalText ? `${label}合計` : label,
    value: totalText ?? components,
    note: totalText && components,
  };
}

export function CaseSnapshot({ inputs }: { inputs: FimFormInputs }) {
  const koyamaAdmissionFim = valueWithUnit(inputs.koyama_fim_total_a, "点");
  const snapshot: SnapshotValue[] = [
    { label: "年齢", value: valueWithUnit(inputs.age, "歳") },
    { label: "性別", value: valueWithUnit(inputs.sex) },
    {
      label: "評価時点の発症後日数",
      value: valueWithUnit(
        inputs[ONSET_DAY_FIELD] ?? inputs[ONSET_DAY_ALIASES[0]],
        "日"
      ),
    },
    {
      label: "BBS / FBS",
      value: valueWithUnit(inputs.bbs_score ?? inputs.fbs_score, "点"),
    },
    fimSnapshot(
      "FIM",
      inputs.fim_total,
      inputs.fim_motor_total ?? inputs.fim_motor,
      inputs.fim_cognitive_total ?? inputs.fim_cognitive
    ),
    { label: "入院時 年齢", value: valueWithUnit(inputs.admission_age, "歳") },
    {
      label: "入院時 BBS",
      value: valueWithUnit(inputs.admission_bbs_score, "点"),
    },
    fimSnapshot(
      "入院時 FIM",
      inputs.admission_fim_total,
      inputs.admission_fim_motor_total,
      inputs.admission_fim_cognitive_total
    ),
    {
      label: "入院時 FIM歩行",
      value: valueWithUnit(inputs.admission_fim_walk, "点"),
    },
    {
      label: "入棟3週後 FIM運動",
      value: valueWithUnit(inputs.week3_fim_motor_total, "点"),
    },
    {
      label: "Koyama A 入院時FIM",
      value:
        koyamaAdmissionFim !== valueWithUnit(inputs.admission_fim_total, "点")
          ? koyamaAdmissionFim
          : undefined,
    },
    {
      label: "Koyama B 再評価時FIM",
      value: valueWithUnit(inputs.koyama_fim_total_b, "点"),
    },
  ];
  const values = snapshot.filter(field => field.value);
  if (values.length === 0) return null;

  return (
    <dl
      aria-label="入力済みの主な評価値"
      className="flex flex-wrap gap-x-4 gap-y-2"
    >
      {values.map(field => (
        <div key={field.label}>
          <dt className="text-xs text-muted-foreground">{field.label}</dt>
          <dd className="text-sm font-semibold tabular-nums">
            {field.value}
            {field.note && (
              <span className="block text-xs font-normal text-muted-foreground">
                {field.note}
              </span>
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}
