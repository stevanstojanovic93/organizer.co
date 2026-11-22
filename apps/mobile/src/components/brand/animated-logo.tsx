import { useEffect } from 'react';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/** Logo geometry (viewBox 0 0 160 160) */
const VB = 160;
const ARC_LEN = 245;
// Arc starts at the top-right end and runs counter-clockwise to the right end.
const ARC_D = 'M83.566 27.120 A53 53 0 1 0 132.347 88.291';
const PHONE_CX = 43.5;
const PHONE_CY = 60.5;

/** Timeline in seconds */
const T = {
  arc: [0.25, 1.15],
  phone: [1.05, 1.65],
  dot: [1.6, 2.0],
  introEnd: 2.0,
  // loop only
  hold: 0.9,
  fadeOut: 0.35,
} as const;
const LOOP_TOTAL = T.introEnd + T.hold + T.fadeOut;

export type LogoColors = {
  ink: string;      // circle, phone outline, dot
  phone: string;    // phone screen fill
};

export const LIGHT_COLORS: LogoColors = { ink: '#2B2D2F', phone: '#E8DFD0' };
export const DARK_COLORS: LogoColors = { ink: '#E8DFD0', phone: '#2B2D2F' };

type Props = {
  size?: number;
  /** true = loader (repeats), false = plays once (splash) */
  loop?: boolean;
  /** speed multiplier, e.g. 1.3 for a snappier loader */
  speed?: number;
  colors?: LogoColors;
  onFinish?: () => void;
  accessibilityLabel?: string;
};

// --- worklet helpers -------------------------------------------------------
const seg = (t: number, a: number, b: number) => {
  'worklet';
  return Math.min(1, Math.max(0, (t - a) / (b - a)));
};
const easeInOutCubic = (x: number) => {
  'worklet';
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
};
const backOut = (x: number, s: number) => {
  'worklet';
  const k = x - 1;
  return 1 + (s + 1) * k * k * k + s * k * k;
};

export default function AnimatedLogo({
  size = 160,
  loop = false,
  speed = 1,
  colors = LIGHT_COLORS,
  onFinish,
  accessibilityLabel,
}: Props) {
  const reduceMotion = useReducedMotion();
  const t = useSharedValue(reduceMotion ? T.introEnd : 0);

  useEffect(() => {
    if (reduceMotion) {
      t.value = T.introEnd;
      onFinish?.();
      return;
    }
    t.value = 0;
    if (loop) {
      t.value = withRepeat(
        withTiming(LOOP_TOTAL, { duration: (LOOP_TOTAL * 1000) / speed, easing: Easing.linear }),
        -1,
        false,
      );
    } else {
      t.value = withTiming(
        T.introEnd,
        { duration: (T.introEnd * 1000) / speed, easing: Easing.linear },
        (done) => {
          if (done && onFinish) scheduleOnRN(onFinish);
        },
      );
    }
    return () => cancelAnimation(t);
  }, [loop, speed, reduceMotion, onFinish, t]);

  // whole-logo fade for a seamless loop restart
  const rootStyle = useAnimatedStyle(() => {
    if (!loop) return { opacity: 1 };
    const out = seg(t.value, T.introEnd + T.hold, LOOP_TOTAL);
    return { opacity: 1 - out };
  });

  const arcProps = useAnimatedProps(() => {
    const p = easeInOutCubic(seg(t.value, T.arc[0], T.arc[1]));
    return {
      strokeDashoffset: ARC_LEN * (1 - p),
      opacity: p > 0.005 ? 1 : 0,
    };
  });

  // Phone pops around its own centre (translate trick works on every RN version)
  const k = size / VB;
  const dx = (PHONE_CX - VB / 2) * k;
  const dy = (PHONE_CY - VB / 2) * k;
  const phoneStyle = useAnimatedStyle(() => {
    const p = seg(t.value, T.phone[0], T.phone[1]);
    const s = p > 0 ? backOut(p, 1.9) : 0;
    return {
      opacity: p > 0 ? 1 : 0,
      transform: [
        { translateX: dx },
        { translateY: dy },
        { rotate: `${(1 - p) * -25}deg` },
        { scale: Math.max(s, 0.0001) },
        { translateX: -dx },
        { translateY: -dy },
      ],
    };
  });

  const dotProps = useAnimatedProps(() => {
    const p = seg(t.value, T.dot[0], T.dot[1]);
    return { r: p > 0 ? 12 * Math.max(0, backOut(p, 2.4)) : 0 };
  });

  const box = { width: size, height: size };
  const layer = { position: 'absolute' as const, left: 0, top: 0, ...box };

  return (
    <Animated.View
      style={[box, rootStyle]}
      accessible
      accessibilityRole={loop ? 'progressbar' : 'image'}
      accessibilityLabel={accessibilityLabel}
    >
      {/* 1. circle */}
      <Svg width={size} height={size} style={layer} viewBox={`0 0 ${VB} ${VB}`}>
        <AnimatedPath
          d={ARC_D}
          stroke={colors.ink}
          strokeWidth={22}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={[ARC_LEN, 1000]}
          animatedProps={arcProps}
        />
      </Svg>

      {/* 2. phone */}
      <Animated.View style={[layer, phoneStyle]}>
        <Svg width={size} height={size} viewBox={`0 0 ${VB} ${VB}`}>
          <G rotation={-35} origin={`${PHONE_CX}, ${PHONE_CY}`}>
            <Rect x={20} y={22} width={47} height={77} rx={21} fill={colors.phone} stroke={colors.ink} strokeWidth={11} />
            <Rect x={34} y={34} width={19} height={5} rx={2.5} fill={colors.ink} />
            <Path d="M35 86H52" stroke={colors.ink} strokeWidth={4} strokeLinecap="round" />
          </G>
        </Svg>
      </Animated.View>

      {/* 3. dot */}
      <Svg width={size} height={size} style={layer} viewBox={`0 0 ${VB} ${VB}`}>
        <AnimatedCircle cx={113} cy={38} fill={colors.ink} animatedProps={dotProps} />
      </Svg>
    </Animated.View>
  );
}
