import React from "react";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical } from "lucide-react";
const SortableItem = ({ id, children, itemClassName }) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id,
  });
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
    zIndex: isDragging ? 1 : 0,
    position: "relative",
    display: "flex",
    alignItems: "center",
    gap: "calc(10px * var(--bsm-spacing-scale))",
  };
  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`sortable-item ${itemClassName || ""}`}
    >
      <div
        {...attributes}
        {...listeners}
        aria-label="Drag to reorder"
        style={{
          cursor: "grab",
          display: "flex",
          alignItems: "center",
          touchAction: "none",
        }}
        className="drag-handle"
      >
        <GripVertical
          size={20}
          color="var(--text-color-secondary)"
          aria-hidden="true"
        />
      </div>
      <div
        style={{
          flex: 1,
          width: "100%",
        }}
      >
        {children}
      </div>
    </div>
  );
};
const DraggableList = ({
  items,
  onReorder,
  renderItem,
  className,
  itemClassName,
}) => {
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 5,
      },
    }),
    useSensor(TouchSensor, {
      activationConstraint: {
        delay: 250,
        tolerance: 5,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );
  const handleDragEnd = (event) => {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      const oldIndex = items.findIndex((item) => item.id === active.id);
      const newIndex = items.findIndex((item) => item.id === over.id);
      if (oldIndex < 0 || newIndex < 0) return;
      const newItems = arrayMove(items, oldIndex, newIndex);
      onReorder(newItems);
    }
  };
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={handleDragEnd}
    >
      <SortableContext
        items={items.map((item) => item.id)}
        strategy={verticalListSortingStrategy}
      >
        <div
          className={`draggable-list ${className || ""}`}
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "calc(10px * var(--bsm-spacing-scale))",
          }}
        >
          {items.map((item, index) => (
            <SortableItem
              key={item.id}
              id={item.id}
              itemClassName={itemClassName}
            >
              {renderItem(item, index)}
            </SortableItem>
          ))}
        </div>
      </SortableContext>
    </DndContext>
  );
};
export default DraggableList;
