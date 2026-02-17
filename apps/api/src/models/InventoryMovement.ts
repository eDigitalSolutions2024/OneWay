import { Schema, model } from "mongoose";

const inventoryMovementSchema = new Schema(
    {
        itemId: {
            type: Schema.Types.ObjectId,
            ref: "InventoryItem",
            require: true
        },

        type: {
            type: String,
            enum: ["in", "out", "adjust"],
            required: true
        },

        qty: {
            type: Number,
            required: true
        },

        ref: {
            type: String,
            default: "",
        },

        at: {
            type: Date,
            default: Date.now
        },

        by: {
            type: String,
            default: ""
        },

    },
    {
        timestamps: true
    }
);

inventoryMovementSchema.index({ itemId: 1, at: -1});

export default model("InventoryMovement", inventoryMovementSchema);
