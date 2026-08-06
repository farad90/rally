/**
 * Item 6 (part 2) — Instagram/Facebook-style crop-before-upload. Works
 * identically on web and native: a fixed-size frame, the picked image
 * behind it scaled to always fully cover the frame, drag to reposition
 * and real two-finger pinch-to-zoom (both via PanResponder's own
 * multi-touch `nativeEvent.touches` — already part of react-native core,
 * no react-native-gesture-handler/reanimated dependency needed, matching
 * this codebase's own precedent of avoiding that native surface for
 * gesture/animation work, see CLAUDE.md's C7 section), plus a zoom slider
 * kept alongside as a second, mouse-only-friendly zoom control for web/
 * desktop where pinch isn't available. Confirming maps the on-screen frame
 * back to the original image's pixel space and calls expo-image-
 * manipulator's real crop+resize — the actual uploaded file is genuinely
 * cropped, not just visually masked.
 */
import React, { useMemo, useRef, useState } from 'react';
import {
  Animated, Image, Modal, PanResponder, Platform, StyleSheet, Text, View,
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

  // Two-finger pinch state, tracked alongside the single-finger pan above.
  // `pan`/`panValue` stay the one shared source of truth for the image's
  // on-screen offset either way — pinch just writes to them directly
  // (absolute) instead of through Animated.event's relative-delta path,
  // so a gesture that starts as a drag and picks up a second finger (or
  // vice versa) can switch modes mid-gesture without a visible jump.
  const pinch = useRef<{ active: boolean; startDistance: number; startZoom: number; startPan: { x: number; y: number }; midX: number; midY: number }>({
    active: false, startDistance: 0, startZoom: MIN_ZOOM, startPan: { x: 0, y: 0 }, midX: 0, midY: 0,
  });

  const touchDistance = (touches: { pageX: number; pageY: number }[]) => {
    const dx = touches[0].pageX - touches[1].pageX;
    const dy = touches[0].pageY - touches[1].pageY;
    return Math.sqrt(dx * dx + dy * dy);
  };

  const beginPinch = (touches: { pageX: number; pageY: number; locationX: number; locationY: number }[]) => {
    pan.flattenOffset();
    pinch.current = {
      active: true,
      startDistance: touchDistance(touches),
      startZoom: zoomRef.current,
      startPan: { ...panValue.current },
      midX: (touches[0].locationX + touches[1].locationX) / 2,
      midY: (touches[0].locationY + touches[1].locationY) / 2,
    };
  };

  const beginPan = () => {
    pinch.current.active = false;
    pan.setOffset(panValue.current);
    pan.setValue({ x: 0, y: 0 });
  };

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (evt) => {
        const touches = evt.nativeEvent.touches;
        if (touches.length === 2) beginPinch(touches);
        else beginPan();
      },
      onPanResponderMove: (evt, gesture) => {
        const touches = evt.nativeEvent.touches;
        if (touches.length === 2) {
          if (!pinch.current.active) beginPinch(touches);
          const { startDistance, startZoom, startPan, midX, midY } = pinch.current;
          const nextZoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, startZoom * (touchDistance(touches) / startDistance)));
          zoomRef.current = nextZoom;
          setZoom(nextZoom);
          // Anchor the zoom at the pinch midpoint: keep whatever image
          // pixel sat under that midpoint at gesture start visually under
          // the same on-screen point as zoom changes, not just "zoom from
          // the top-left" — the difference between this feeling like a
          // real pinch and feeling like the image drifting underneath it.
          const startScale = baseScale * startZoom;
          const contentX = (midX - startPan.x) / startScale;
          const contentY = (midY - startPan.y) / startScale;
          const nextScale = baseScale * nextZoom;
          const clamped = clamp(midX - contentX * nextScale, midY - contentY * nextScale, nextZoom);
          panValue.current = clamped;
          pan.setValue(clamped);
        } else {
          if (pinch.current.active) beginPan();
          Animated.event([null, { dx: pan.x, dy: pan.y }], { useNativeDriver: false })(evt, gesture);
        }
      },
      onPanResponderRelease: () => {
        pan.flattenOffset();
        const raw = pan as unknown as { x: { _value: number }; y: { _value: number } };
        const clamped = clamp(raw.x._value, raw.y._value, zoomRef.current);
        panValue.current = clamped;
        pan.setValue(clamped);
        pinch.current.active = false;
      },
      onPanResponderTerminate: () => {
        pan.flattenOffset();
        const raw = pan as unknown as { x: { _value: number }; y: { _value: number } };
        const clamped = clamp(raw.x._value, raw.y._value, zoomRef.current);
        panValue.current = clamped;
        pan.setValue(clamped);
        pinch.current.active = false;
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
      {/* Instagram-style gesture navigation (2026-08-06) — opts this whole
          modal out of the global web drag-down-to-back listener
          (src/lib/webSwipeNavigation.ts): this surface owns its own
          pinch/pan/drag gestures (the crop frame below) and can occupy the
          full viewport including the top strip that listener watches.
          `dataSet` is RN Web's convention for a real `data-*` DOM
          attribute; harmless/ignored on native. */}
      <View style={s.backdrop} {...(Platform.OS === 'web' ? { dataSet: { gestureLock: 'true' } } : null)}>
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
