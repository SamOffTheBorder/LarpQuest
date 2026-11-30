// Expected outputs captured from the accepted prototype (experiments/world-map/index.html,
// loaded headlessly through load-core.mjs with poisoned Math.random and Date).
// Do not edit to make a mismatch pass: a mismatch means the port diverged.
// Digest: sha256 of Atlas.canonical(world) / of the SVG string; element count by tag regex.

export interface TileFixture {
  tile: number;
  regionSha: string;
  cells: number;
  coasts: number;
  rivers: number;
  roads: number;
  svgSha: string;
  svgBytes: number;
}
export interface WorldFixture {
  seed: string;
  params?: { landPermille: number; mountainPermille: number; settlementCount: number; widthKm: number };
  canonicalSha: string;
  svgSha: string;
  svgBytes: number;
  elements: number;
  landCells: number;
  rivers: number;
  settlements: number;
  roads: number;
  tiles: TileFixture[];
  route?: { from: string; to: string; status: string; lengthMetres?: number; effortMetres?: number; edges?: number };
}

export const FIXTURES: readonly WorldFixture[] = [
  {
    "seed": "1",
    "canonicalSha": "926409de35295351dfda3930c7b609f89386b5efeafd2c1de14cb75ac9b9fb5b",
    "svgSha": "25bfe1ec2124ad804587bcfd72d53f4d1afce63a399151ae4182613ed5d64396",
    "svgBytes": 258227,
    "elements": 1553,
    "landCells": 277,
    "rivers": 20,
    "settlements": 13,
    "roads": 13,
    "tiles": [
      {
        "tile": 0,
        "regionSha": "11cb208acf16e19f78b569d367cfb75cc5defee97fe96ad58ea0e657ce6b547d",
        "cells": 5266,
        "coasts": 0,
        "rivers": 0,
        "roads": 0,
        "svgSha": "ddff8d495c721d733da6f0a32adc14dcb72009ba1bf8fb3a06db454fe8332b3e",
        "svgBytes": 4224
      },
      {
        "tile": 5,
        "regionSha": "3dd51f7f03aa5734d4e78cac7ba51f81c7deaaba9bbffaf0a11c4196229799d5",
        "cells": 5349,
        "coasts": 68,
        "rivers": 7,
        "roads": 38,
        "svgSha": "c67f2c8db1b62cbd5fa57335fbd0eac14b2edecb068bacba1ab4d33d38904cf6",
        "svgBytes": 784147
      },
      {
        "tile": 10,
        "regionSha": "833aba3f845ff1d13b568dce0f1ea17f7c2f18c6951ac39c418bf11404d4ff19",
        "cells": 5367,
        "coasts": 43,
        "rivers": 5,
        "roads": 11,
        "svgSha": "3f6f7bf47afa7fd4a2878fc0ef75e28544bc5141794c95ecb563e12ea6f39e7b",
        "svgBytes": 405929
      },
      {
        "tile": 15,
        "regionSha": "e9ced86818e1be7c25ca7e652c82f865772e7d0d3eed5719f24d02c93c5ab3e3",
        "cells": 5248,
        "coasts": 0,
        "rivers": 0,
        "roads": 0,
        "svgSha": "57e2eefec926493ab7e11ac5733d4b00734c35f855cf55f4599c2759dc153a36",
        "svgBytes": 4226
      }
    ],
    "route": {
      "from": "site:813",
      "to": "site:1586",
      "status": "ok",
      "lengthMetres": 262803,
      "effortMetres": 416729,
      "edges": 16
    }
  },
  {
    "seed": "42",
    "canonicalSha": "3331ceaee282cb804f9d4f57f5ef79aa7efb682d5e7a143bc44ea9d440567bb8",
    "svgSha": "e18d275fca00f44819ce452815e558a822eebf7d4e8aea22f497b2ce1aea2b0b",
    "svgBytes": 326860,
    "elements": 1997,
    "landCells": 338,
    "rivers": 22,
    "settlements": 14,
    "roads": 12,
    "tiles": [],
    "route": {
      "from": "site:925",
      "to": "site:1665",
      "status": "no-land-route"
    }
  },
  {
    "seed": "storyforge",
    "canonicalSha": "95550ddc02b183c1f1c0208ef4e5eef40ca329ee5c1f5824a57a70e4928ed808",
    "svgSha": "f6f0f8fb948c434b75fc56054776aba51feef05820cb610d79b0cebb50813043",
    "svgBytes": 297750,
    "elements": 1867,
    "landCells": 310,
    "rivers": 17,
    "settlements": 15,
    "roads": 13,
    "tiles": [
      {
        "tile": 0,
        "regionSha": "679e785ca6ba666e0caa4d84135fdbb2f6f68938f50ec50a9d697f3ccb834d46",
        "cells": 5267,
        "coasts": 0,
        "rivers": 0,
        "roads": 0,
        "svgSha": "c9429090ee2d81a04557eecfb600657e14e7ffe7965cfef1ce1fc0fc2813f22e",
        "svgBytes": 4231
      },
      {
        "tile": 5,
        "regionSha": "5436f71aa79f96321e1d58a46f41fcf8e1480a35ac5fd350798a9f83cad31022",
        "cells": 5304,
        "coasts": 72,
        "rivers": 5,
        "roads": 13,
        "svgSha": "36a4dff611da7e9b1440b7b32b0f5cac34825c98c7d960b94a42df365bf87671",
        "svgBytes": 697685
      },
      {
        "tile": 10,
        "regionSha": "5f6537b7692d8b4504f3fd5d0a8b9e4945f02dbc91a0225f34628e2a32e27ef1",
        "cells": 5352,
        "coasts": 84,
        "rivers": 7,
        "roads": 20,
        "svgSha": "d6f9bd3bc4ae2bacbdf1449206c6efa0c1d9f55c1484c55b5b735bab701de286",
        "svgBytes": 1020145
      },
      {
        "tile": 15,
        "regionSha": "d8214a7f14a26db55600e38c7625ab701cafee6aaa1733137593f177a53e89a6",
        "cells": 5217,
        "coasts": 0,
        "rivers": 0,
        "roads": 0,
        "svgSha": "364a2b922fa67fd70528d95b8650d7190f3f4cd32d49e9b82785601c8b5dba73",
        "svgBytes": 4233
      }
    ],
    "route": {
      "from": "site:638",
      "to": "site:1727",
      "status": "no-land-route"
    }
  },
  {
    "seed": "konoha",
    "canonicalSha": "8d2a7d33912b3d06e20cd3bb5afd063222a56e4183d710c59e4ca49c64c75b00",
    "svgSha": "f89463ffcadb21066be6c2a9edebd67174ae4e27946c6d82b145387d55a84328",
    "svgBytes": 280625,
    "elements": 1726,
    "landCells": 303,
    "rivers": 21,
    "settlements": 14,
    "roads": 14,
    "tiles": [],
    "route": {
      "from": "site:872",
      "to": "site:1597",
      "status": "ok",
      "lengthMetres": 345066,
      "effortMetres": 508037,
      "edges": 21
    }
  },
  {
    "seed": "a-very-long-seed-string-0123456789",
    "canonicalSha": "aea5ca90b13584999ad27b718ca6c3e8bb0c930edcf7098e80a5a42a973c5e9a",
    "svgSha": "a8bde463458c40523cc4c912cfdd05fbdc97abcb952d33b40e53ac69f25e0398",
    "svgBytes": 366583,
    "elements": 2238,
    "landCells": 400,
    "rivers": 23,
    "settlements": 18,
    "roads": 18,
    "tiles": [],
    "route": {
      "from": "site:936",
      "to": "site:1853",
      "status": "ok",
      "lengthMetres": 293596,
      "effortMetres": 456119,
      "edges": 17
    }
  },
  {
    "seed": "extremes",
    "params": {
      "landPermille": 800,
      "mountainPermille": 500,
      "settlementCount": 64,
      "widthKm": 10000
    },
    "canonicalSha": "692895aa6aebf6b3838278f0c30eb3962d51c19f89d38c0a17bad3fdb061a181",
    "svgSha": "609dc2edcca81147bdd53131ec43a39909d1d9b049a80c9be311a7bc59cad536",
    "svgBytes": 489183,
    "elements": 3105,
    "landCells": 600,
    "rivers": 24,
    "settlements": 21,
    "roads": 22,
    "tiles": [
      {
        "tile": 0,
        "regionSha": "a1e2a2cd252652d4f9489c509a18ca2be0ab71c6ba8e6601afaaa3faa7ecbb09",
        "cells": 5236,
        "coasts": 16,
        "rivers": 1,
        "roads": 0,
        "svgSha": "ba096aeb0740c40a0f3fbd6df49f6b3ab80edae9247466e780f0505ebea2f250",
        "svgBytes": 67669
      },
      {
        "tile": 5,
        "regionSha": "8b1b613de02b4e89d44dade2f20df0b7c8ca7ffbc43fc77d2b252790fc6b9f37",
        "cells": 5315,
        "coasts": 39,
        "rivers": 5,
        "roads": 21,
        "svgSha": "9cc593c2b6d9497a45cb564d82f70f6a61a57c9c91e4024ac00d37b4544a99b8",
        "svgBytes": 1173823
      },
      {
        "tile": 10,
        "regionSha": "aa8bef15dc1c75db0b3afe04e2abbf495f9343a4d2d7c423a011a59a5cc73131",
        "cells": 5325,
        "coasts": 62,
        "rivers": 4,
        "roads": 27,
        "svgSha": "bbc14d464cef8764b7032cd6d46ba7dadc848c646889fb735bf47346a495103d",
        "svgBytes": 1326201
      },
      {
        "tile": 15,
        "regionSha": "9e9ad2383d533bf9af1b893b54d6fbf284f524e5bdae0e879a63cdf260dd8d21",
        "cells": 5217,
        "coasts": 0,
        "rivers": 0,
        "roads": 0,
        "svgSha": "28a65cdcc1f986089cec3e1b34c83c22162bc18c3de3e0edba8b10c07130f263",
        "svgBytes": 4230
      }
    ],
    "route": {
      "from": "site:731",
      "to": "site:1930",
      "status": "ok",
      "lengthMetres": 7219868,
      "effortMetres": 11974535,
      "edges": 43
    }
  },
  {
    "seed": "atlas",
    "canonicalSha": "e22adff272587c6e32e6242f7924133ad722e57e087cae1be05fe616fcf78bb2",
    "svgSha": "a9e1e0f93509b9579311d7aa8d4dc8c5756da4e0534e871e594ab543595222de",
    "svgBytes": 217950,
    "elements": 1344,
    "landCells": 222,
    "rivers": 12,
    "settlements": 11,
    "roads": 10,
    "tiles": [],
    "route": {
      "from": "site:817",
      "to": "site:1732",
      "status": "ok",
      "lengthMetres": 282592,
      "effortMetres": 455077,
      "edges": 18
    }
  },
  {
    "seed": "coast-001",
    "canonicalSha": "9ddef9d77950f9cae99a4f123f66e1818fe4376fffce7ad02a42ee8bbf3ce6d1",
    "svgSha": "207cfe04730346537c052f380182a09ae8068df2accd40b4e32284f638fd1672",
    "svgBytes": 336688,
    "elements": 2044,
    "landCells": 360,
    "rivers": 25,
    "settlements": 17,
    "roads": 15,
    "tiles": [],
    "route": {
      "from": "site:873",
      "to": "site:1835",
      "status": "no-land-route"
    }
  },
  {
    "seed": "islands",
    "canonicalSha": "3e918a701ea27e917df4189fadbe90f65efbfa2f660c461af1c9be258be00669",
    "svgSha": "6fb2552c81348de5a6659785f09e2385b9938b395b966ff934539d6265727472",
    "svgBytes": 301445,
    "elements": 1872,
    "landCells": 332,
    "rivers": 23,
    "settlements": 14,
    "roads": 14,
    "tiles": [
      {
        "tile": 0,
        "regionSha": "5e23f876da579598b2218645b4737a23fa7c6903af526c8ead344fff96147d97",
        "cells": 5295,
        "coasts": 0,
        "rivers": 0,
        "roads": 0,
        "svgSha": "933103460309800b44a7bce35a9fabdcbe73abef966ae142982972266c30b473",
        "svgBytes": 4232
      },
      {
        "tile": 5,
        "regionSha": "ae1351091e8afd1502d4755aed235cdbae87ee3ed78b8fe61ad297831b3b073e",
        "cells": 5395,
        "coasts": 66,
        "rivers": 10,
        "roads": 29,
        "svgSha": "d67dad5a456178f49457eef4b3600b02898bd8c093943b22f2714caab784a1c0",
        "svgBytes": 1167344
      },
      {
        "tile": 10,
        "regionSha": "f7c7e01f568f0c267ed876cc67fb75eb11c90d12de1015a7fbc19a6286fea740",
        "cells": 5325,
        "coasts": 84,
        "rivers": 4,
        "roads": 8,
        "svgSha": "8de4bf2cafdb7591665cbba12e6ef2ddb0b90ebe7d5511ad3662b3633daf4887",
        "svgBytes": 444808
      },
      {
        "tile": 15,
        "regionSha": "430daf36f0fcf6ea800c3f2155b642adde908008ae396a084b6a5ba8a93ff41f",
        "cells": 5214,
        "coasts": 0,
        "rivers": 0,
        "roads": 0,
        "svgSha": "191d681e1cb18b87697e4abeb1e9bd31dd5a9d83267efbd8de07e4ab602404ff",
        "svgBytes": 4234
      }
    ],
    "route": {
      "from": "site:864",
      "to": "site:1785",
      "status": "ok",
      "lengthMetres": 335266,
      "effortMetres": 529995,
      "edges": 19
    }
  },
  {
    "seed": "雪",
    "canonicalSha": "eea46ed0cf86731eed7bd9b96305f04adef7580e6022a30f3b36b98afce4aeb8",
    "svgSha": "5b5de1cf5279c87446557b458534c40ce723ddeff552e9f1f2ca046bb6cccc0c",
    "svgBytes": 346753,
    "elements": 2185,
    "landCells": 394,
    "rivers": 17,
    "settlements": 16,
    "roads": 14,
    "tiles": [],
    "route": {
      "from": "site:856",
      "to": "site:1851",
      "status": "no-land-route"
    }
  }
];
