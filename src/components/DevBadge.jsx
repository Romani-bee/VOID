import React from 'react';
import { MAIN_DEVELOPER_UID } from '../constants';
import { Icon } from '../ui-helpers';

export const DevBadge = ({ uid, isMain: isMainProp }) => {
  const isMain = isMainProp ?? uid === MAIN_DEVELOPER_UID;
  return (
    <span
      style={{ marginLeft: 6, display: "inline-flex", alignItems: "center", verticalAlign: "middle" }}
      title={isMain ? "Главный разработчик" : "Разработчик"}
    >
      {isMain ? <Icon name="devBadge" size={16} /> : <Icon name="check" size={16} style={{ color: "#0088cc" }} />}
    </span>
  );
};
