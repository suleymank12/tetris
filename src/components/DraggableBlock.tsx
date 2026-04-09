import React, { useRef, useMemo } from 'react';
import { View, PanResponder, StyleProp, ViewStyle } from 'react-native';
import { InstanceShape } from '../constants/shapes';
import { CELL_SIZE, THEME, TRAY_SCALE, BOARD_SIZE } from '../constants/theme';
import { JellyCell } from './JellyCell';

interface DraggableBlockProps {
  shape: InstanceShape;
  hidden?: boolean;
  onDragStart: (shape: InstanceShape, pageX: number, pageY: number, localX: number, localY: number) => void;
  onDragMove: (pageX: number, pageY: number) => void;
  onDragEnd: (pageX: number, pageY: number) => void;
  style?: StyleProp<ViewStyle>;
}

/** Renders a shape at FULL (1:1 grid) size */
const RenderShape: React.FC<{ shape: InstanceShape }> = ({ shape }) => (
  <View style={{ flexDirection: 'column' }}>
    {shape.matrix.map((row, y) => (
      <View key={y} style={{ flexDirection: 'row' }}>
        {row.map((cell, x) =>
          cell ? (
            <JellyCell key={x} filled color={THEME.jellyColors[shape.colorIndex]} />
          ) : (
            <View key={x} style={{ width: CELL_SIZE, height: CELL_SIZE }} />
          )
        )}
      </View>
    ))}
  </View>
);

/** Renders a shape scaled down for the tray preview, auto-fits wide shapes */
const RenderShapeScaled: React.FC<{ shape: InstanceShape }> = ({ shape }) => {
  const baseCellSize = CELL_SIZE * TRAY_SCALE;
  const scaledMargin = 0.4;

  // Auto-shrink if shape is too wide or tall for 1/3 of the screen
  const cols = shape.matrix[0].length;
  const rows = shape.matrix.length;
  const maxSlotSize = (BOARD_SIZE - 16) / 3 - 20; // approx slot width minus padding
  const naturalWidth = cols * (baseCellSize + scaledMargin * 2);
  const naturalHeight = rows * (baseCellSize + scaledMargin * 2);
  const fitScale = Math.min(1, maxSlotSize / Math.max(naturalWidth, naturalHeight));
  const scaledCell = baseCellSize * fitScale;

  return (
    <View style={{ flexDirection: 'column' }}>
      {shape.matrix.map((row, y) => (
        <View key={y} style={{ flexDirection: 'row' }}>
          {row.map((cell, x) =>
            cell ? (
              <View
                key={x}
                style={{
                  width: scaledCell,
                  height: scaledCell,
                  margin: scaledMargin,
                  borderRadius: 4,
                  backgroundColor: THEME.jellyColors[shape.colorIndex],
                  // 3D jelly effect
                  borderWidth: 1.5,
                  borderTopColor: 'rgba(255,255,255,0.45)',
                  borderLeftColor: 'rgba(255,255,255,0.3)',
                  borderBottomColor: 'rgba(0,0,0,0.15)',
                  borderRightColor: 'rgba(0,0,0,0.1)',
                }}
              />
            ) : (
              <View key={x} style={{ width: scaledCell, height: scaledCell, margin: scaledMargin }} />
            )
          )}
        </View>
      ))}
    </View>
  );
};

const DraggableBlockInner: React.FC<DraggableBlockProps> = ({
  shape,
  hidden,
  onDragStart,
  onDragMove,
  onDragEnd,
  style,
}) => {
  const cbRef = useRef({ onDragStart, onDragMove, onDragEnd, shape });
  cbRef.current = { onDragStart, onDragMove, onDragEnd, shape };

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: (e) => {
          const { pageX, pageY, locationX, locationY } = e.nativeEvent;
          cbRef.current.onDragStart(cbRef.current.shape, pageX, pageY, locationX, locationY);
        },
        onPanResponderMove: (e) => {
          cbRef.current.onDragMove(e.nativeEvent.pageX, e.nativeEvent.pageY);
        },
        onPanResponderRelease: (e) => {
          cbRef.current.onDragEnd(e.nativeEvent.pageX, e.nativeEvent.pageY);
        },
        onPanResponderTerminate: (e) => {
          cbRef.current.onDragEnd(e.nativeEvent.pageX, e.nativeEvent.pageY);
        },
      }),
    []
  );

  return (
    <View
      style={[
        style,
        {
          opacity: hidden ? 0 : 1,
          minWidth: 72,                    // Bigger touch area (was 60)
          minHeight: 72,                   // Bigger touch area (was 60)
          alignItems: 'center',
          justifyContent: 'center',
          padding: 10,
        },
      ]}
      hitSlop={{ top: 20, bottom: 20, left: 20, right: 20 }}
      {...panResponder.panHandlers}
    >
      <RenderShapeScaled shape={shape} />
    </View>
  );
};

export const DraggableBlock = Object.assign(DraggableBlockInner, { RenderShape });
