import { PageHeader } from '@/components/common'
import { UploadForm } from '@/components/upload/UploadForm'

export default function UploadPage() {
  return (
    <>
      <PageHeader
        title="Upload Document"
        description="Add a PDF or image and describe it so it can be found later."
      />
      <UploadForm />
    </>
  )
}
