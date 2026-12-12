// REQ-VIS-03: data type, unit, min/max of the color scale, period.
// The min/max start at the fixed range in sensorRanges.json; the user can
// narrow them to see small differences (e.g. a year of temperature).
import styled from "styled-components";
import { useEffect, useState } from "react";
import { SENSOR_RANGES } from "../../config/sensorRanges";
import { cssGradient, defaultDomain, type Domain } from "../../utils/colorScale";
import useSensorValueStore from "../../store/sensorValueStore";

const Box = styled.div`
  position: absolute;
  right: ${({ theme }) => theme.spacing.s05};
  bottom: ${({ theme }) => theme.spacing.s07};
  width: 240px;
  padding: ${({ theme }) => theme.spacing.s05};
  background-color: ${({ theme }) => theme.color.layer01};
  border: 1px solid ${({ theme }) => theme.color.borderSubtle01};
`;

const Title = styled.p`
  ${({ theme }) => theme.type.headingCompact01}
  color: ${({ theme }) => theme.color.textPrimary};
`;

const Meta = styled.p`
  ${({ theme }) => theme.type.helperText01}
  color: ${({ theme }) => theme.color.textHelper};
  margin-top: ${({ theme }) => theme.spacing.s02};
`;

const Bar = styled.div<{ $gradient: string }>`
  height: ${({ theme }) => theme.spacing.s03};
  margin-top: ${({ theme }) => theme.spacing.s05};
  background: ${({ $gradient }) => $gradient};
`;

const Ticks = styled.div`
  display: flex;
  justify-content: space-between;
  gap: ${({ theme }) => theme.spacing.s03};
  margin-top: ${({ theme }) => theme.spacing.s02};
`;

const NumberInput = styled.input`
  width: 72px;
  height: 24px;
  padding: 0 ${({ theme }) => theme.spacing.s02};
  border: none;
  border-bottom: 1px solid ${({ theme }) => theme.color.borderSubtle01};
  border-radius: 0;
  background-color: ${({ theme }) => theme.color.layer02};
  font-family: ${({ theme }) => theme.fontFamily.mono};
  font-size: 12px;
  line-height: 16px;
  color: ${({ theme }) => theme.color.textPrimary};

  &:last-child {
    text-align: right;
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.color.focus};
    outline-offset: -2px;
  }
`;

const Actions = styled.div`
  display: flex;
  gap: ${({ theme }) => theme.spacing.s03};
  margin-top: ${({ theme }) => theme.spacing.s03};
`;

const TextButton = styled.button`
  padding: 0;
  border: none;
  background: none;
  ${({ theme }) => theme.type.helperText01}
  color: ${({ theme }) => theme.color.interactive};
  cursor: pointer;

  &:disabled {
    color: ${({ theme }) => theme.color.textHelper};
    cursor: default;
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.color.focus};
  }
`;

const round = (v: number) => Math.round(v * 10) / 10;

// Value at quantile q (0..1) of sorted values, linear between neighbors.
const quantile = (sorted: number[], q: number) => {
  const pos = (sorted.length - 1) * q;
  const i = Math.floor(pos);
  const next = sorted[Math.min(i + 1, sorted.length - 1)];
  return sorted[i] + (next - sorted[i]) * (pos - i);
};

export default function Legend() {
  const { points, sensorType, period, domain: chosen, setDomain } = useSensorValueStore();
  const domain: Domain | null = sensorType ? chosen ?? defaultDomain(sensorType) : null;

  // Text in the two inputs; applied on Enter or blur.
  const [draft, setDraft] = useState<[string, string]>(["", ""]);
  useEffect(() => {
    if (domain) setDraft([String(domain[0]), String(domain[1])]);
  }, [domain?.[0], domain?.[1]]);

  if (!sensorType || !domain || points.length === 0) return null;
  const { label, unit } = SENSOR_RANGES[sensorType];

  const apply = () => {
    const min = Number(draft[0]);
    const max = Number(draft[1]);
    if (draft[0].trim() && draft[1].trim() && Number.isFinite(min) && Number.isFinite(max) && min < max) {
      setDomain([min, max]);
    } else {
      setDraft([String(domain[0]), String(domain[1])]); // invalid: put the old values back
    }
  };
  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") apply();
  };

  // Fit to the middle 90% so a few faulty sensors do not set the range.
  const sorted = points.map((p) => p.value).sort((a, b) => a - b);
  const dataMin = round(quantile(sorted, 0.05));
  const dataMax = round(quantile(sorted, 0.95));

  return (
    <Box role="group" aria-label={`${label} 범례`}>
      <Title>
        평균 {label} ({unit})
      </Title>
      {period && (
        <Meta>
          {period.start} – {period.end} · 센서 {points.length}개
        </Meta>
      )}
      <Bar $gradient={cssGradient(sensorType)} />
      <Ticks>
        <NumberInput
          type="number"
          step="any"
          aria-label={`색 범위 최솟값 (${unit})`}
          value={draft[0]}
          onChange={(e) => setDraft([e.target.value, draft[1]])}
          onBlur={apply}
          onKeyDown={onKeyDown}
        />
        <NumberInput
          type="number"
          step="any"
          aria-label={`색 범위 최댓값 (${unit})`}
          value={draft[1]}
          onChange={(e) => setDraft([draft[0], e.target.value])}
          onBlur={apply}
          onKeyDown={onKeyDown}
        />
      </Ticks>
      <Meta>
        이 화면 값(5–95%): {dataMin} – {dataMax} {unit}
      </Meta>
      <Actions>
        <TextButton
          type="button"
          disabled={dataMin >= dataMax}
          onClick={() => setDomain([dataMin, dataMax])}
        >
          값 범위에 맞추기
        </TextButton>
        <TextButton type="button" disabled={chosen === null} onClick={() => setDomain(null)}>
          기본값
        </TextButton>
      </Actions>
    </Box>
  );
}
