// REQ-VIS-03: data type, unit, fixed min/max of the color scale, period.
import styled from "styled-components";
import { SENSOR_RANGES } from "../../config/sensorRanges";
import { cssGradient } from "../../utils/colorScale";
import useSensorValueStore from "../../store/sensorValueStore";

const Box = styled.div`
  position: absolute;
  right: ${({ theme }) => theme.spacing.s05};
  bottom: ${({ theme }) => theme.spacing.s07};
  width: 240px;
  padding: ${({ theme }) => theme.spacing.s05};
  background-color: ${({ theme }) => theme.color.layer01};
  border: 1px solid ${({ theme }) => theme.color.borderSubtle01};
  pointer-events: none;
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
  margin-top: ${({ theme }) => theme.spacing.s02};
  font-family: ${({ theme }) => theme.fontFamily.mono};
  font-size: 12px;
  line-height: 16px;
  color: ${({ theme }) => theme.color.textSecondary};
`;

export default function Legend() {
  const { points, sensorType, period } = useSensorValueStore();
  if (!sensorType || points.length === 0) return null;

  const { label, unit, display } = SENSOR_RANGES[sensorType];
  return (
    <Box role="note" aria-label={`${label} 범례`}>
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
        <span>≤ {display[0]}</span>
        <span>≥ {display[1]}</span>
      </Ticks>
    </Box>
  );
}
