declare namespace React {
  export type ReactNode = any;
  export type PropsWithChildren<P = unknown> = P & { children?: ReactNode; key?: any };
  export type FC<P = {}> = (props: PropsWithChildren<P>) => any;
  export type ComponentType<P = {}> = any;

  export interface Context<T> {
    Provider: any;
    Consumer: any;
    displayName?: string;
  }

  export function createContext<T>(defaultValue: T): Context<T>;
  export function useContext<T>(context: Context<T>): T;
  export function useState<T>(initialState: T | (() => T)): [T, (val: T | ((prev: T) => T)) => void];
  export function useEffect(effect: () => void | (() => void), deps?: any[]): void;
  export function useMemo<T>(factory: () => T, deps?: any[]): T;
  export function useCallback<T extends (...args: any[]) => any>(callback: T, deps?: any[]): T;
  export function createElement(type: any, props?: any, ...children: any[]): any;
}

declare namespace JSX {
  interface Element extends React.ReactNode {}
  interface IntrinsicElements {
    [elemName: string]: any;
  }
}

declare module 'react' {
  export = React;
}

declare module 'react-native' {
  export type ViewStyle = any;
  export type TextStyle = any;
  export type ImageStyle = any;
  export type StyleProp<T> = any;

  export const View: any;
  export const Text: any;
  export const TouchableOpacity: any;
  export const TextInput: any;
  export type TextInput = any;
  export const FlatList: any;
  export type FlatList = any;
  export const ScrollView: any;
  export type ScrollView = any;
  export const ActivityIndicator: any;
  export const RefreshControl: any;
  export const SafeAreaView: any;
  export const StatusBar: any;
  export const Alert: any;
  export const Modal: any;
  export const Switch: any;
  export const Image: any;
  export const Linking: any;
  export const Platform: any;
  export const KeyboardAvoidingView: any;
  export const Animated: any;
  export const Dimensions: any;
  export const AppState: any;
  export type AppStateStatus = any;
  export const BackHandler: any;
  export const LogBox: any;
  export const Share: any;
  export const Easing: any;
  export const Keyboard: any;
  export const NativeModules: any;
  export const StyleSheet: {
    create<T extends Record<string, any>>(styles: T): T;
    absoluteFillObject: any;
    hairlineWidth: number;
  };
}

declare module 'expo-status-bar' {
  export const StatusBar: any;
}
