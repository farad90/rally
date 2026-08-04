/**
 * Item 6 (part 2) — Instagram/Facebook-style crop-before-upload. Works
 * identically on web and native: a fixed-size frame, the picked image
 * behind it scaled to always fully cover the frame, drag to reposition
 * (PanResponder — already part of react-native core, no new gesture-
 * handler dependency needed) and a small zoom slider (same PanResponder
 * primitive, no slider library). Confirming maps the on-screen frame back
 * to the original image's pixel space and calls expo-image-manipulator's
 * real crop+resize — the actual uploaded file is genuinely cropped, not
 * just visually masked.
 */
import React, { useMemo, useRef, useState } from 'react';
import {
  Animated, Image, Modal, PanResponder, StyleSheet, Text, View,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import { Btn, useFonts2 } from './ui';
import { color, radius, space } from '@/theme/tokens';

const MIN_ZOOM = 1;
const MAX_ZOOM = 3;

export type CropShape = 'square' | 'cover';

interface Props {
  visible: boolean;
  uri: string | null;
  shape: CropShape;
  onCancel: () => void;
  onConfirm: (uri: string) => void;
}

export function ImageCropModal({ visible, uri, shape, onCancel, onConfirm }: Props) {
  const { t } = useTranslation();
  const f = useFonts2();
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number } | null>(null);
  const [zoom, setZoom] = useState(MIN_ZOOM);
  const [busy, setBusy] = useState(false);
  const pan = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;
  const panValue = useRef({ x: 0, y: 0 });
  const zoomRef = useRef(MIN_ZOOM);

  const frame = shape === 'square' ? { w: 280, h: 280 } : { w: 300, h: 150 };

  // At zoom=1 the image is scaled (cover-fit) so it exactly fills the
  // frame in whichever dimension would otherwise leave a gap.
  const baseScale = useMemo(() => {
    if (!naturalSize) return 1;
    return Math.max(frame.w / naturalSize.w, frame.h / naturalSize.h);
  }, [naturalSize, frame.w, frame.h]);

  React.useEffect(() => {
    if (!uri) return;
    setNaturalSize(null);
    setZoom(MIN_ZOOM);
    zoomRef.current = MIN_ZOOM;
    pan.setValue({ x: 0, y: 0 });
    panValue.current = { x: 0, y: 0 };
    Image.getSize(uri, (w, h) => setNaturalSize({ w, h }), () => setNaturalSize({ w: frame.w, h: frame.h }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uri]);

  const clamp = (x: number, y: number, z: number) => {
    if (!naturalSize) return { x: 0, y: 0 };
    const dispW = naturalSize.w * baseScale * z;
    const dispH = naturalSize.h * baseScale * z;
    // translate is the image's top-left relative to the frame's top-left —
    // must stay <= 0 and the image's bottom-right must stay >= frame size,
    // i.e. translate >= frame - dispW, so the frame is always fully covered.
    const minX = frame.w - dispW;
    const minY = frame.h - dispH;
    return { x: Math.min(0, Math.max(minX, x)), y: Math.min(0, Math.max(minY, y)) };
  };

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: () => {
        pan.setOffset(panValue.current);
        pan.setValue({ x: 0, y: 0 });
      },
      onPanResponderMove: Animated.event([null, { dx: pan.x, dy: pan.y }], { useNativeDriver: false }),
      onPanResponderRelease: () => {
        pan.flattenOffset();
        const raw = pan as unknown as { x: { _value: number }; y: { _value: number } };
        const clamped = clamp(raw.x._value, raw.y._value, zoomRef.current);
        panValue.current = clamped;
        pan.setValue(clamped);
      },
    }),
  ).current;

  // Simple zoom slider — tracks the drag's cumulative delta (gestureState.dx)
  // relative to the zoom value at gesture start, rather than an absolute
  // page position, so it needs no screen-coordinate measurement and works
  // identically on web and native with the same PanResponder primitive
  // already used for the drag-to-reposition frame above.
  const sliderWidth = 220;
  const zoomAtGrant = useRef(MIN_ZOOM);
  const sliderResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: () => { zoomAtGrant.current = zoomRef.current; },
      onPanResponderMove: (_evt, gesture) => {
        const nextZoom = Math.min(
          MAX_ZOOM,
          Math.max(MIN_ZOOM, zoomAtGrant.current + (gesture.dx / sliderWidth) * (MAX_ZOOM - MIN_ZOOM)),
        );
        zoomRef.current = nextZoom;
        setZoom(nextZoom);
        const clamped = clamp(panValue.current.x, panValue.current.y, nextZoom);
        panValue.current = clamped;
        pan.setValue(clamped);
      },
    }),
  ).current;

  const onConfirmPress = async () => {
    if (!uri || !naturalSize || busy) return;
    setBusy(true);
    try {
      const z = zoomRef.current;
      const scale = baseScale * z;
      const originX = Math.max(0, -panValue.current.x / scale);
      const originY = Math.max(0, -panValue.current.y / scale);
      const width = Math.min(naturalSize.w - originX, frame.w / scale);
      const height = Math.min(naturalSize.h - originY, frame.h / scale);
      const outputW = shape === 'square' ? 800 : 1200;
      const outputH = shape === 'square' ? 800 : 600;
      const result = await manipulateAsync(
        uri,
        [
          { crop: { originX, originY, width, height } },
          { resize: { width: outputW, height: outputH } },
        ],
        { compress: 0.9, format: SaveFormat.JPEG },
      );
      onConfirm(result.uri);
    } finally {
      setBusy(false);
    }
  };

  if (!uri) return null;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={s.backdrop}>
        <Text style={[s.title, { fontFamily: f.bodyBold }]}>{t('crop_title')}</Text>
        <View
          style={[
            s.frame,
            { width: frame.w, height: frame.h, borderRadius: shape === 'square' ? frame.w / 2 : radius.card },
          ]}
          {...panResponder.panHandlers}
        >
          {naturalSize ? (
            <Animated.Image
              source={{ uri }}
              style={{
                position: 'absolute',
                width: naturalSize.w * baseScale * zoom,
                height: naturalSize.h * baseScale * zoom,
                transform: pan.getTranslateTransform(),
              }}
            />
          ) : null}
        </View>
        <Text style={[s.hint, { fontFamily: f.body }]}>{t('crop_hint')}</Text>

        <View style={s.sliderTrack} {...sliderResponder.panHandlers}>
          <View style={s.sliderTrackBg} />
          <View style={[s.sliderFill, { width: `${((zoom - MIN_ZOOM) / (MAX_ZOOM - MIN_ZOOM)) * 100}%` }]} />
          <View style={[s.sliderThumb, { left: `${((zoom - MIN_ZOOM) / (MAX_ZOOM - MIN_ZOOM)) * 100}%` }]} />
        </View>

        <View style={s.actions}>
          <Btn label={t('crop_cancel')} kind="ghost" onPress={onCancel} />
          <View style={{ width: space.md }} />
          <Btn label={busy ? '…' : t('crop_confirm')} kind="court" onPress={onConfirmPress} />
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  backdrop: {
    flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', alignItems: 'center', justifyContent: 'center', gap: space.md,
  },
  title: { color: color.white, fontSize: 15 },
  frame: {
    overflow: 'hidden', backgroundColor: '#111', borderWidth: 2, borderColor: color.white,
  },
  hint: { color: 'rgba(255,255,255,0.7)', fontSize: 12 },
  sliderTrack: {
    width: 220, height: 28, justifyContent: 'center',
  },
  sliderTrackBg: {
    position: 'absolute', left: 0, right: 0, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.25)',
  },
  sliderFill: {
    position: 'absolute', height: 4, backgroundColor: color.court, borderRadius: 2, left: 0,
  },
  sliderThumb: {
    position: 'absolute', width: 18, height: 18, borderRadius: 9, backgroundColor: color.white,
    marginLeft: -9, top: 5,
  },
  actions: { flexDirection: 'row', marginTop: space.md },
});
