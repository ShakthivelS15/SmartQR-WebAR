import 'react';

declare module 'react' {
  namespace JSX {
    interface IntrinsicElements {
      'a-scene': any;
      'a-assets': any;
      'a-camera': any;
      'a-entity': any;
      'a-video': any;
    }
  }
}
