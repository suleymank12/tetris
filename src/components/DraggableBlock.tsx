import React, { useRef, useMemo } from 'react';
import { View, PanResponder, StyleProp, ViewStyle } from 'react-native';
import { InstanceShape } from '../constants/shapes';
import { CELL_SIZE, THEME, TRAY_SCALE, BOARD_SIZE, useThemeTick } from '../constants/theme';

interface DraggableBlockProps {
  shape: InstanceShape;
  hidden?: boolean;
  onDragStart: (shape: InstanceShape, pageX: number, pageY: number, localX: number, localY: number) => void;
  onDragMove: (pageX: number, pageY: number) => void;
  onDragEnd: (pageX: number, pageY: number) => void;
  onDragCancel?: () => void;
  style?: StyleProp<ViewStyle>;
}

/**
 * Full-size floating drag portal. Each filled cell renders independently
 * with the same chamfered bevel used on the board so the dragged piece
 * visually matches what's about to land on the grid.
 */
const RenderShapeInner: React.FC<{ shape: InstanceShape }> = ({ shape }) => {
  useThemeTick();
  const color = THEME.jellyColors[shape.colorIndex];
  const gap  = 1;
  const inner = CELL_SIZE - gap * 2;
  const bevelV = Math.max(3, Math.round(inner * 0.115));
  const bevelH = Math.max(2, Math.round(inner * 0.07));
  const corner = Math.max(4, Math.round(inner * 0.13));

  return (
    <View style={{ flexDirection: 'column' }}>
      {shape.matrix.map((row, y) => (
        <View key={y} style={{ flexDirection: 'row' }}>
          {row.map((c, x) =>
            c ? (
              <View
                key={x}
                style={{
                  width: inner,
                  height: inner,
                  margin: gap,
                  backgroundColor: color,
                  borderRadius: corner,
                  borderTopWidth:    bevelV,
                  borderBottomWidth: bevelV,
                  borderLeftWidth:   bevelH,
                  borderRightWidth:  bevelH,
                  borderTopColor:    'rgba(255,255,255,0.45)',
                  borderLeftColor:   'rgba(255,255,255,0.28)',
                  borderBottomColor: 'rgba(0,0,0,0.42)',
                  borderRightColor:  'rgba(0,0,0,0.24)',
                }}
              >
                {/* Sheen + under-shadow — matches JellyCell so the drag
                    portal reads as the same chunky 3D block about to land. */}
                <View pointerEvents="none" style={{
                  position: 'absolute',
                  top: 0, left: 0, right: 0,
                  height: '38%',
                  backgroundColor: 'rgba(255,255,255,0.22)',
                  borderTopLeftRadius: corner * 0.85,
                  borderTopRightRadius: corner * 0.85,
                }} />
                <View pointerEvents="none" style={{
                  position: 'absolute',
                  bottom: 0, left: 0, right: 0,
                  height: '22%',
                  backgroundColor: 'rgba(0,0,0,0.22)',
                  borderBottomLeftRadius: corner * 0.85,
                  borderBottomRightRadius: corner * 0.85,
                }} />
              </View>
            ) : (
              <View key={x} style={{ width: CELL_SIZE, height: CELL_SIZE }} />
            )
          )}
        </View>
      ))}
    </View>
  );
};
const RenderShape = React.memo(RenderShapeInner);

/** Tray preview — smaller, scaled to fit the slot. Same bevel recipe as the
 *  board so the tray piece reads as a preview of its placed form. */
const RenderShapeScaledInner: React.FC<{ shape: InstanceShape }> = ({ shape }) => {
  useThemeTick();
  const baseCellSize = CELL_SIZE * TRAY_SCALE;

  const cols = shape.matrix[0].length;
  const rows = shape.matrix.length;
  const maxSlotSize = (BOARD_SIZE - 16) / 3 - 20;
  const cellMargin = 1;
  const naturalWidth = cols * (baseCellSize + cellMargin * 2);
  const naturalHeight = rows * (baseCellSize + cellMargin * 2);
  const fitScale = Math.min(1, maxSlotSize / Math.max(naturalWidth, naturalHeight));
  const scaledCell = baseCellSize * fitScale;
  const bevelV = Math.max(2.5, scaledCell * 0.115);
  const bevelH = Math.max(2,   scaledCell * 0.07);
  const corner = Math.max(3,   scaledCell * 0.13);
  const color  = THEME.jellyColors[shape.colorIndex];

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
                  margin: cellMargin,
                  backgroundColor: color,
                  borderRadius: corner,
                  borderTopWidth:    bevelV,
                  borderBottomWidth: bevelV,
                  borderLeftWidth:   bevelH,
                  borderRightWidth:  bevelH,
                  borderTopColor:    'rgba(255,255,255,0.45)',
                  borderLeftColor:   'rgba(255,255,255,0.28)',
                  borderBottomColor: 'rgba(0,0,0,0.42)',
                  borderRightColor:  'rgba(0,0,0,0.24)',
                  elevation: 2,
                  shadowColor: '#000',
                  shadowOpacity: 0.22,
                  shadowOffset: { width: 0, height: 2 },
                  shadowRadius: 4,
                }}
              >
                {/* Sheen + under-shadow — matches JellyCell + drag portal so
                    the tray preview reads as the same 3D block, just scaled. */}
                <View pointerEvents="none" style={{
                  position: 'absolute',
                  top: 0, left: 0, right: 0,
                  height: '38%',
                  backgroundColor: 'rgba(255,255,255,0.22)',
                  borderTopLeftRadius: corner * 0.85,
                  borderTopRightRadius: corner * 0.85,
                }} />
                <View pointerEvents="none" style={{
                  position: 'absolute',
                  bottom: 0, left: 0, right: 0,
                  height: '22%',
                  backgroundColor: 'rgba(0,0,0,0.22)',
                  borderBottomLeftRadius: corner * 0.85,
                  borderBottomRightRadius: corner * 0.85,
                }} />
              </View>
            ) : (
              <View key={x} style={{ width: scaledCell, height: scaledCell, margin: cellMargin }} />
            )
          )}
        </View>
      ))}
    </View>
  );
};
const RenderShapeScaled = React.memo(RenderShapeScaledInner);

const DraggableBlockInner: React.FC<DraggableBlockProps> = ({
  shape,
  hidden,
  onDragStart,
  onDragMove,
  onDragEnd,
  onDragCancel,
  style,
}) => {
  const cbRef = useRef({ onDragStart, onDragMove, onDragEnd, onDragCancel, shape });
  cbRef.current = { onDragStart, onDragMove, onDragEnd, onDragCancel, shape };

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
        // Another responder stole the gesture (e.g. OS interruption) —
        // cancel without placing. Otherwise a block would snap into wherever
        // the finger happened to be when the gesture was hijacked.
        onPanResponderTerminate: () => {
          cbRef.current.onDragCancel?.();
        },
        onPanResponderTerminationRequest: () => false,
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

const MemoDraggable = React.memo(DraggableBlockInner);
export const DraggableBlock = Object.assign(MemoDraggable, { RenderShape });
