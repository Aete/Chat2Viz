// REQ-VIS-03: data type, unit, min/max of the color scale, period.
// The range follows the values on the map (5–95 %) by default, so small
// differences such as a year of temperature are visible. "고정 범위" switches to
// the fixed range in sensorRanges.json; typing min/max keeps that range.
import styled from "styled-components";
import { useEffect, useState } from "react";
import { SENSOR_RANGES } from "../../config/sensorRanges";
import { heatmapGradient, type Domain } from "../../utils/colorScale";
import useSensorValueStore, {
  resolveDomain,
  type DomainMode,
} from "../../store/sensorValueStore";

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

const MODE_TEXT: Record<DomainMode, string> = {
  auto: "색 범위: 이 화면 값의 5–95 %",
  fixed: "색 범위: 고정 (모든 지역 같은 색)",
  custom: "색 범위: 직접 입력",
};

export default function Legend() {
  const state = useSensorValueStore();
  const { points, sensorType, period, domainMode, setDomainMode, setCustomDomain } = state;
  const domain: Domain | null = resolveDomain(state);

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
      if (min !== domain[0] || max !== domain[1]) setCustomDomain([min, max]);
    } else {
      setDraft([String(domain[0]), String(domain[1])]); // invalid: put the old values back
    }
  };
  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") apply();
  };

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
      <Bar $gradient={heatmapGradient()} />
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
      <Meta>{MODE_TEXT[domainMode]}</Meta>
      <Actions>
        <TextButton
          type="button"
          disabled={domainMode === "auto"}
          onClick={() => setDomainMode("auto")}
        >
          값 범위에 맞추기
        </TextButton>
        <TextButton
          type="button"
          disabled={domainMode === "fixed"}
          onClick={() => setDomainMode("fixed")}
        >
          고정 범위
        </TextButton>
      </Actions>
    </Box>
  );
}
