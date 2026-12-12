import styled from "styled-components";
import { Column, LayerState } from "../../../types";
import { SetterOrUpdater } from "recoil";

const LayerSettingContainer = styled.div`
  display: flex;
  flex-direction: column;
  padding: 20px;
  width: 200px;
  box-sizing: border-box;

  & h2 {
    ${({ theme }) => theme.type.headingCompact01}
    color: ${({ theme }) => theme.color.textPrimary};
    border-bottom: 1px solid ${({ theme }) => theme.color.borderSubtle01};
    padding-bottom: 8px;
    margin-bottom: 16px;
  }
`;

const Label = styled.label`
  margin-bottom: ${({ theme }) => theme.spacing.s03};
  ${({ theme }) => theme.type.label01}
  color: ${({ theme }) => theme.color.textSecondary};
`;

const Select = styled.select`
  height: ${({ theme }) => theme.layout.controlHeightMd};
  padding: 0 ${({ theme }) => theme.spacing.s05};
  ${({ theme }) => theme.type.bodyCompact01}
  border: none;
  border-bottom: 1px solid ${({ theme }) => theme.color.borderStrong01};
  border-radius: 0;
  background-color: ${({ theme }) => theme.color.field01};
  color: ${({ theme }) => theme.color.textPrimary};
  margin-bottom: ${({ theme }) => theme.spacing.s05};
  width: 150px;
  outline: 2px solid transparent;
  outline-offset: -2px;

  &:hover {
    background-color: ${({ theme }) => theme.color.fieldHover01};
  }

  &:focus {
    outline-color: ${({ theme }) => theme.color.focus};
  }

  & option {
    background-color: ${({ theme }) => theme.color.layer01};
    color: ${({ theme }) => theme.color.textPrimary};
  }
`;

export default function LayerSetting({
  layer,
  layerRecoilState,
  height,
}: {
  layer: string;
  layerRecoilState: [LayerState, SetterOrUpdater<LayerState>];
  height: boolean;
}) {
  const [layerState, setLayerState] = layerRecoilState;
  return (
    <LayerSettingContainer>
      <h2>{layer}</h2>
      <Label>Color by:</Label>
      <Select
        id="layer1-color"
        value={layerState.colorColumn}
        onChange={(e) => {
          setLayerState((prev) => ({
            ...prev,
            colorColumn: e.target.value as Column,
          }));
        }}
      >
        <option value={Column.TEMPERATURE}>Temperature(℃)</option>
        <option value={Column.HUMIDITY}>Humidity</option>
        <option value={Column.DEFACTO}>De facto Pop</option>
      </Select>
      {height && (
        <>
          <Label>Height by:</Label>
          <Select
            id="layer1-height"
            value={layerState.heightColumn}
            onChange={(e) => {
              setLayerState((prev) => ({
                ...prev,
                heightColumn: e.target.value as Column,
              }));
            }}
          >
            <option value={Column.TEMPERATURE}>Temperature (℃)</option>
            <option value={Column.HUMIDITY}>Humidity</option>
            <option value={Column.DEFACTO}>De facto Pop</option>
          </Select>
        </>
      )}
    </LayerSettingContainer>
  );
}
