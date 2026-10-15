// Comprehensive TextDecoder, TextEncoder, btoa, and atob polyfills for Hermes & React Native
(function () {
  function decodeUtf8(bytes) {
    let out = '';
    let i = 0;
    const len = bytes.length;
    while (i < len) {
      const c = bytes[i++];
      if (c < 128) {
        out += String.fromCharCode(c);
      } else if (c > 191 && c < 224) {
        const c2 = bytes[i++];
        out += String.fromCharCode(((c & 31) << 6) | (c2 & 63));
      } else if (c > 223 && c < 240) {
        const c2 = bytes[i++];
        const c3 = bytes[i++];
        out += String.fromCharCode(((c & 15) << 12) | ((c2 & 63) << 6) | (c3 & 63));
      } else if (c > 239 && c < 248) {
        const c2 = bytes[i++];
        const c3 = bytes[i++];
        const c4 = bytes[i++];
        let u = (((c & 7) << 18) | ((c2 & 63) << 12) | ((c3 & 63) << 6) | (c4 & 63)) - 0x10000;
        out += String.fromCharCode(0xd800 + (u >> 10), 0xdc00 + (u & 1023));
      } else {
        out += String.fromCharCode(c);
      }
    }
    return out;
  }

  function decodeLatin1(bytes) {
    let out = '';
    const len = bytes.length;
    for (let i = 0; i < len; i++) {
      out += String.fromCharCode(bytes[i]);
    }
    return out;
  }

  class CustomTextDecoder {
    constructor(label = 'utf-8') {
      const enc = (label || 'utf-8').toLowerCase().replace(/[^a-z0-9]/g, '');
      this.encoding = enc;
    }

    decode(input) {
      if (!input) return '';
      let bytes;
      if (input instanceof Uint8Array) {
        bytes = input;
      } else if (ArrayBuffer.isView(input)) {
        bytes = new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
      } else if (input instanceof ArrayBuffer) {
        bytes = new Uint8Array(input);
      } else {
        bytes = new Uint8Array(input);
      }

      if (
        this.encoding === 'latin1' ||
        this.encoding === 'iso88591' ||
        this.encoding === 'ascii' ||
        this.encoding === 'binary' ||
        this.encoding === 'windows1252'
      ) {
        return decodeLatin1(bytes);
      }

      return decodeUtf8(bytes);
    }
  }

  class CustomTextEncoder {
    constructor() {
      this.encoding = 'utf-8';
    }

    encode(str = '') {
      const s = String(str);
      const n = s.length;
      const res = [];
      for (let i = 0; i < n; i++) {
        let c = s.charCodeAt(i);
        if (c < 128) {
          res.push(c);
        } else if (c < 2048) {
          res.push((c >> 6) | 192, (c & 63) | 128);
        } else if (
          (c & 0xfc00) === 0xd800 &&
          i + 1 < n &&
          (s.charCodeAt(i + 1) & 0xfc00) === 0xdc00
        ) {
          c = 0x10000 + ((c & 0x03ff) << 10) + (s.charCodeAt(++i) & 0x03ff);
          res.push((c >> 18) | 240, ((c >> 12) & 63) | 128, ((c >> 6) & 63) | 128, (c & 63) | 128);
        } else {
          res.push((c >> 12) | 224, ((c >> 6) & 63) | 128, (c & 63) | 128);
        }
      }
      return new Uint8Array(res);
    }
  }

  // Force override to ensure latin1 support for jsPDF & fast-png
  global.TextDecoder = CustomTextDecoder;
  global.TextEncoder = CustomTextEncoder;
  if (typeof window !== 'undefined') {
    window.TextDecoder = CustomTextDecoder;
    window.TextEncoder = CustomTextEncoder;
  }

  // Base64 polyfills
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=';
  if (typeof global.btoa === 'undefined') {
    global.btoa = function (input = '') {
      let str = String(input);
      let output = '';
      for (
        let block = 0, charCode, i = 0, map = chars;
        str.charAt(i | 0) || ((map = '='), i % 1);
        output += map.charAt(63 & (block >> (8 - (i % 1) * 8)))
      ) {
        charCode = str.charCodeAt((i += 3 / 4));
        if (charCode > 0xff) {
          throw new Error("'btoa' failed: The string to be encoded contains characters outside of the Latin1 range.");
        }
        block = (block << 8) | charCode;
      }
      return output;
    };
  }
  if (typeof global.atob === 'undefined') {
    global.atob = function (input = '') {
      let str = String(input).replace(/[=]+$/, '');
      let output = '';
      if (str.length % 4 === 1) {
        throw new Error("'atob' failed: The string to be decoded is not correctly encoded.");
      }
      for (
        let bc = 0, bs = 0, buffer, i = 0;
        (buffer = str.charAt(i++));
        ~buffer && ((bs = bc % 4 ? bs * 64 + buffer : buffer), bc++ % 4)
          ? (output += String.fromCharCode(255 & (bs >> ((-2 * bc) & 6))))
          : 0
      ) {
        buffer = chars.indexOf(buffer);
      }
      return output;
    };
  }
})();
