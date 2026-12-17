const assets = {
  "5709": {
    "edit": "/figma/1192-5709-bf3dc.svg",
    "delete": "/figma/1192-5709-1c126.svg",
    "arrow": "/figma/1192-5709-cf7f2.svg",
    "search": "/figma/1192-5709-ccf1a.svg",
    "brand": "/figma/1192-5709-75e3c.svg"
  },
  "4572": {
    "edit": "/figma/1192-4572-ad5e8.svg",
    "delete": "/figma/1192-4572-62e1b.svg",
    "arrow": "/figma/1192-4572-cf7f2.svg",
    "search": "/figma/1192-4572-ccf1a.svg"
  },
  "6208": {
    "reset": "/figma/1192-6208-2505a.svg",
    "arrow": "/figma/1192-6208-b0702.svg"
  },
  "5220": {
    "add": "/figma/1192-5220-371cf.svg",
    "reset": "/figma/1192-5220-2c47d.svg",
    "graph": "/figma/1192-5220-32c90.svg"
  }
};
export function DesignIcon({ frame, name }) { return <img className="design-icon" src={assets[frame][name]} alt="" />; }
