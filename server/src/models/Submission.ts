import mongoose, { Schema, type Model } from 'mongoose';

export interface ISubmission {
  _id: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  analysis: string;
  analysisWordCount: number;
  model: string;
  contentHash: string;
  createdAt: Date;
  updatedAt: Date;
}

const submissionSchema = new Schema<ISubmission>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'userId is required'],
      index: true
    },
    analysis: {
      type: String,
      required: [true, 'Analysis is required'],
      trim: true,
      validate: {
        validator: (value: string) => {
          const words = value.trim().split(/\s+/).filter(Boolean).length;
          return words >= 1 && words <= 100;
        },
        message: 'Analysis must contain between 1 and 100 words'
      }
    },
    analysisWordCount: {
      type: Number,
      required: [true, 'analysisWordCount is required'],
      min: [1, 'analysisWordCount must be at least 1'],
      max: [100, 'analysisWordCount cannot exceed 100'],
      validate: {
        validator: Number.isInteger,
        message: 'analysisWordCount must be an integer'
      }
    },
    model: {
      type: String,
      required: [true, 'model is required'],
      trim: true
    },
    contentHash: {
      type: String,
      required: [true, 'contentHash is required']
    }
  },
  {
    collection: 'submissions',
    timestamps: true,
    suppressReservedKeysWarning: true
  }
);

submissionSchema.index({ userId: 1, createdAt: -1 });
submissionSchema.index({ userId: 1, contentHash: 1 });

export const Submission: Model<ISubmission> =
  mongoose.models.Submission ??
  mongoose.model<ISubmission>('Submission', submissionSchema);
