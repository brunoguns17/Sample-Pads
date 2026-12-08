import React from 'react';
import { Pressable } from 'react-native';

// Substituto do TouchableOpacity sem o "clique" do sistema no Android.
// (No RN 0.81 o TouchableOpacity ignora touchSoundDisabled e sempre toca o som.)
export default function SilentTouchable({ style, activeOpacity = 0.2, children, ...props }) {
  return (
    <Pressable
      android_disableSound
      {...props}
      style={({ pressed }) => [style, pressed && { opacity: activeOpacity }]}
    >
      {children}
    </Pressable>
  );
}
